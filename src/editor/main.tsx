import { createRoot } from "react-dom/client";
import { Editor } from "./Editor";

// ─── Editor entry point — mount React root ──────────────────────────────────

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Missing #root element in editor.html");

createRoot(rootEl).render(<Editor />);
