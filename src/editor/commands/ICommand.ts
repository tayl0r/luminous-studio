// ─── ICommand — interface for undoable commands ──────────────────────────────

export interface ICommand {
  execute(): void;
  undo(): void;
  description: string;
}
