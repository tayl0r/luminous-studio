import { useCallback, useEffect, useRef, useState } from "react";
import { loadObject, sendAiMessageStreaming, getErrorMessage } from "../persistence/ApiClient";
import { deserialize } from "../persistence/PrefabSerializer";
import { useEditorStore } from "../EditorContext";
import { buildSystemPrompt } from "./ai-modeler-prompt";

// ─── AI Modeler Console ────────────────────────────────────────────────────────

interface AiMessage {
  role: "user" | "assistant" | "error";
  text: string;
  streaming?: boolean;
  toolStatus?: string;
}

const LS_SESSION_ID = "ai-modeler-session-id";
const LS_SESSION_STARTED = "ai-modeler-session-started";
const LS_MESSAGES = "ai-modeler-messages";
const MAX_MESSAGES = 100;

function loadSessionId(): string {
  let id = localStorage.getItem(LS_SESSION_ID);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(LS_SESSION_ID, id);
  }
  return id;
}

function loadMessages(): AiMessage[] {
  try {
    const raw = localStorage.getItem(LS_MESSAGES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.slice(-MAX_MESSAGES).map((m: AiMessage) => ({
        role: m.role,
        text: m.text,
      }));
    }
  } catch { /* ignore */ }
  return [];
}

function persistMessages(msgs: AiMessage[]): void {
  const cleaned = msgs.slice(-MAX_MESSAGES).map((m) => ({ role: m.role, text: m.text }));
  localStorage.setItem(LS_MESSAGES, JSON.stringify(cleaned));
}

interface AiModelerConsoleProps {
  expanded: boolean;
  onToggle: () => void;
}

export function AiModelerConsole({ expanded, onToggle }: AiModelerConsoleProps) {
  const store = useEditorStore();
  const [messages, setMessages] = useState<AiMessage[]>(loadMessages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [sessionId, setSessionId] = useState(loadSessionId);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const streamTextRef = useRef("");

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Focus input when expanded
  useEffect(() => {
    if (expanded) inputRef.current?.focus();
  }, [expanded]);

  // Abort on unmount
  useEffect(() => () => abortRef.current?.abort(), []);

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    const isNew = !localStorage.getItem(LS_SESSION_STARTED);
    const userMsg: AiMessage = { role: "user", text };
    const updated = [...messages, userMsg];
    setMessages(updated);
    persistMessages(updated);
    setInput("");
    setLoading(true);
    streamTextRef.current = "";

    const controller = new AbortController();
    abortRef.current = controller;

    // Show empty streaming assistant message immediately
    const streamingMsg: AiMessage = { role: "assistant", text: "", streaming: true };
    setMessages([...updated, streamingMsg]);

    try {
      // Prepend system prompt on the first message of a new session
      let payload = text;
      if (isNew) {
        if (!store.currentPrefabName) {
          const errMsg = "Open a prefab before using AI Modeler.";
          const withError = [...updated, { role: "error" as const, text: errMsg }];
          setMessages(withError);
          persistMessages(withError);
          setLoading(false);
          return;
        }
        const systemPrompt = buildSystemPrompt(
          store.currentPrefabName,
          store.prefabTree,
        );
        payload = systemPrompt + "\n\n---\n\nUser request: " + text;
      }

      const result = await sendAiMessageStreaming(
        sessionId,
        payload,
        isNew,
        {
          onChunk: (chunkText: string) => {
            streamTextRef.current = chunkText;
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.streaming) {
                next[next.length - 1] = { ...last, text: chunkText };
              }
              return next;
            });
          },
          onTool: (tool) => {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.streaming) {
                next[next.length - 1] = { ...last, toolStatus: `Using ${tool.name}...` };
              }
              return next;
            });
          },
          onToolResult: () => {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.streaming) {
                next[next.length - 1] = { ...last, toolStatus: undefined };
              }
              return next;
            });
          },
        },
        controller.signal,
      );

      localStorage.setItem(LS_SESSION_STARTED, "true");
      const finalMsg: AiMessage = { role: "assistant", text: result.response };
      const withResponse = [...updated, finalMsg];
      setMessages(withResponse);
      persistMessages(withResponse);

      // Reload the prefab from disk (Claude CLI may have written to it)
      const name = store.currentPrefabName;
      if (name) {
        try {
          const data = await loadObject("prefab", name);
          const rootNode = deserialize(data);
          store.loadPrefab(name, rootNode);
        } catch { /* prefab file may not have changed */ }
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      const errMsg = getErrorMessage(err);
      const withError = [...updated, { role: "error" as const, text: errMsg }];
      setMessages(withError);
      persistMessages(withError);
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }, [input, loading, messages, sessionId, store]);

  const handleClear = useCallback(() => {
    if (abortRef.current) abortRef.current.abort();
    setMessages([]);
    setInput("");
    setLoading(false);
    localStorage.removeItem(LS_MESSAGES);
    localStorage.removeItem(LS_SESSION_STARTED);
    const newId = crypto.randomUUID();
    setSessionId(newId);
    localStorage.setItem(LS_SESSION_ID, newId);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }, [handleSend]);

  return (
    <div className={`ai-modeler-console ${expanded ? "ai-modeler-expanded" : ""}`}>
      <div className="ai-modeler-header">
        <button className="ai-modeler-toggle-btn" onClick={onToggle}>
          {expanded ? "\u25BE" : "\u25B8"}
        </button>
        <span className="ai-modeler-title">AI MODELER</span>
        <span className="ai-modeler-session-id">{sessionId.slice(0, 8)}</span>
        <div className="ai-modeler-header-actions">
          {expanded && (
            <button className="ai-modeler-clear-btn" onClick={handleClear}>CLEAR</button>
          )}
        </div>
      </div>

      {expanded && (
        <>
          <div className="ai-modeler-messages">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={
                  msg.role === "user"
                    ? "ai-modeler-message-user"
                    : msg.role === "error"
                      ? "ai-modeler-message-error"
                      : "ai-modeler-message-assistant"
                }
              >
                {msg.role === "user" && <span className="ai-modeler-prompt">&gt; </span>}
                {msg.text}
                {msg.streaming && <span className="ai-modeler-cursor" />}
                {msg.toolStatus && (
                  <div className="ai-modeler-tool-status">{msg.toolStatus}</div>
                )}
              </div>
            ))}
            {loading && !messages.some((m) => m.streaming) && (
              <div className="ai-modeler-message-loading">
                <span className="ai-modeler-dots" />
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="ai-modeler-input-bar">
            <textarea
              ref={inputRef}
              className="ai-modeler-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask AI Modeler..."
              rows={1}
              disabled={loading}
            />
            <button
              className="ai-modeler-send-btn"
              onClick={handleSend}
              disabled={loading || !input.trim()}
            >
              SEND
            </button>
          </div>
        </>
      )}
    </div>
  );
}
