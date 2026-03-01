import { useCallback, useEffect, useRef, useState } from "react";
import { loadObject, sendAiMessageStreaming, getErrorMessage } from "../persistence/ApiClient";
import { deserialize } from "../persistence/PrefabSerializer";
import { useEditorStore } from "../EditorContext";

// ─── AI Modeler Console ────────────────────────────────────────────────────────

interface ToolCall {
  name: string;
  inputText: string;
}

interface AiMessage {
  role: "user" | "assistant" | "error";
  text: string;
  streaming?: boolean;
  toolStatus?: string;
  fullPrompt?: string;
  thinkingText?: string;
  toolName?: string;
  toolInputText?: string;
  toolCalls?: ToolCall[];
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
        fullPrompt: m.fullPrompt,
      }));
    }
  } catch { /* ignore */ }
  return [];
}

function persistMessages(msgs: AiMessage[]): void {
  const cleaned = msgs.slice(-MAX_MESSAGES).map((m) => ({
    role: m.role,
    text: m.text,
    fullPrompt: m.fullPrompt,
  }));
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
  const promptRef = useRef<string | undefined>(undefined);
  const thinkingRef = useRef<string | undefined>(undefined);
  const toolCallsRef = useRef<ToolCall[]>([]);
  const detailModalRef = useRef<HTMLPreElement>(null);
  const [promptModal, setPromptModal] = useState<string | null>(null);
  const [detailModal, setDetailModal] = useState<{
    title: string;
    messageIndex: number;
    field: "thinkingText" | "toolCall";
    toolCallIndex?: number;
  } | null>(null);
  const detailModalBody = detailModal
    ? detailModal.field === "thinkingText"
      ? (messages[detailModal.messageIndex]?.thinkingText || "(no content)")
      : detailModal.field === "toolCall" && detailModal.toolCallIndex !== undefined
        ? (messages[detailModal.messageIndex]?.toolCalls?.[detailModal.toolCallIndex]?.inputText
          ?? messages[detailModal.messageIndex]?.toolInputText
          ?? "(no content)")
        : "(no content)"
    : null;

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

  // Auto-scroll detail modal body when streaming content updates
  useEffect(() => {
    const el = detailModalRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      if (isNearBottom) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }, [detailModalBody]);

  // Escape key closes modals
  useEffect(() => {
    if (!detailModal && !promptModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (detailModal) setDetailModal(null);
        else if (promptModal) setPromptModal(null);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [detailModal, promptModal]);

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    const isNew = !localStorage.getItem(LS_SESSION_STARTED);
    if (isNew && !store.currentPrefabName) {
      setMessages((prev) => [...prev, { role: "error", text: "Open a prefab before using AI Modeler." }]);
      return;
    }
    const userMsg: AiMessage = { role: "user", text };
    const updated = [...messages, userMsg];
    setMessages(updated);
    persistMessages(updated);
    setInput("");
    setLoading(true);
    streamTextRef.current = "";
    promptRef.current = undefined;
    thinkingRef.current = undefined;
    toolCallsRef.current = [];

    const controller = new AbortController();
    abortRef.current = controller;

    // Show empty streaming assistant message immediately
    const streamingMsg: AiMessage = { role: "assistant", text: "", streaming: true };
    setMessages([...updated, streamingMsg]);

    try {
      const result = await sendAiMessageStreaming(
        sessionId,
        text,
        isNew,
        store.currentPrefabName ?? undefined,
        {
          onPrompt: (promptText: string) => {
            promptRef.current = promptText;
            // Attach the full prompt to the user message
            setMessages((prev) => {
              const next = [...prev];
              // Find the last user message (second to last, before streaming msg)
              for (let j = next.length - 1; j >= 0; j--) {
                if (next[j].role === "user") {
                  next[j] = { ...next[j], fullPrompt: promptText };
                  break;
                }
              }
              return next;
            });
          },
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
          onThinking: (thinkingText: string) => {
            thinkingRef.current = thinkingText;
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.streaming) {
                next[next.length - 1] = { ...last, thinkingText };
              }
              return next;
            });
          },
          onTool: (tool) => {
            toolCallsRef.current = [...toolCallsRef.current, { name: tool.name, inputText: "" }];
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.streaming) {
                next[next.length - 1] = {
                  ...last,
                  toolStatus: `Using ${tool.name}...`,
                  toolName: tool.name,
                  toolInputText: "",
                  toolCalls: [...toolCallsRef.current],
                };
              }
              return next;
            });
          },
          onToolInput: (json: string) => {
            const calls = toolCallsRef.current;
            if (calls.length > 0) {
              calls[calls.length - 1] = { ...calls[calls.length - 1], inputText: json };
            }
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.streaming) {
                next[next.length - 1] = { ...last, toolInputText: json, toolCalls: [...calls] };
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
      const finalMsg: AiMessage = {
        role: "assistant",
        text: result.response,
        thinkingText: thinkingRef.current,
        toolCalls: toolCallsRef.current.length > 0 ? [...toolCallsRef.current] : undefined,
      };
      const withResponse = [...updated, finalMsg];
      if (promptRef.current) {
        const userIdx = withResponse.findIndex((m) => m === userMsg);
        if (userIdx >= 0) {
          withResponse[userIdx] = { ...withResponse[userIdx], fullPrompt: promptRef.current };
        }
      }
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
    setDetailModal(null);
    setPromptModal(null);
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
                {msg.role === "user" && msg.fullPrompt && (
                  <button
                    className="ai-modeler-info-btn"
                    onClick={() => setPromptModal(msg.fullPrompt!)}
                    title="View full prompt"
                  >
                    i
                  </button>
                )}
                {msg.streaming && <span className="ai-modeler-cursor" />}
                {msg.streaming && msg.thinkingText && (
                  <div className="ai-modeler-tool-status">
                    thinking...
                    <button
                      className="ai-modeler-info-btn"
                      onClick={() => setDetailModal({ title: "THINKING", messageIndex: i, field: "thinkingText" })}
                      title="View thinking"
                    >
                      i
                    </button>
                  </div>
                )}
                {msg.streaming && msg.toolStatus && (
                  <div className="ai-modeler-tool-status">
                    {msg.toolStatus}
                    <button
                      className="ai-modeler-info-btn"
                      onClick={() => setDetailModal({
                        title: `TOOL: ${msg.toolName ?? "unknown"}`,
                        messageIndex: i,
                        field: "toolCall",
                        toolCallIndex: (msg.toolCalls?.length ?? 1) - 1,
                      })}
                      title="View tool input"
                    >
                      i
                    </button>
                  </div>
                )}
                {!msg.streaming && msg.thinkingText && (
                  <div className="ai-modeler-tool-status">
                    thought
                    <button
                      className="ai-modeler-info-btn"
                      onClick={() => setDetailModal({ title: "THINKING", messageIndex: i, field: "thinkingText" })}
                      title="View thinking"
                    >
                      i
                    </button>
                  </div>
                )}
                {!msg.streaming && msg.toolCalls?.map((tc, tci) => (
                  <div key={tci} className="ai-modeler-tool-status">
                    used {tc.name}
                    <button
                      className="ai-modeler-info-btn"
                      onClick={() => setDetailModal({
                        title: `TOOL: ${tc.name}`,
                        messageIndex: i,
                        field: "toolCall",
                        toolCallIndex: tci,
                      })}
                      title="View tool input"
                    >
                      i
                    </button>
                  </div>
                ))}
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

      {promptModal && (
        <div className="ai-modeler-modal-overlay" onClick={() => setPromptModal(null)}>
          <div className="ai-modeler-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ai-modeler-modal-header">
              <span>FULL PROMPT</span>
              <button className="ai-modeler-modal-close" onClick={() => setPromptModal(null)}>X</button>
            </div>
            <pre className="ai-modeler-modal-body">{promptModal}</pre>
          </div>
        </div>
      )}

      {detailModal && (
        <div className="ai-modeler-modal-overlay" onClick={() => setDetailModal(null)}>
          <div className="ai-modeler-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ai-modeler-modal-header">
              <span>{detailModal.title}</span>
              <button className="ai-modeler-modal-close" onClick={() => setDetailModal(null)}>X</button>
            </div>
            <pre ref={detailModalRef} className="ai-modeler-modal-body">{detailModalBody}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
