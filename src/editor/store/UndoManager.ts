import type { ICommand } from "../commands/ICommand";

// ─── UndoManager — command-pattern undo/redo stack ───────────────────────────

const MAX_STACK_SIZE = 100;

export class UndoManager {
  private undoStack: ICommand[] = [];
  private redoStack: ICommand[] = [];

  /** Execute a command, push it to the undo stack, and clear the redo stack. */
  execute(cmd: ICommand): void {
    cmd.execute();
    this.undoStack.push(cmd);

    // Drop oldest when exceeding max size
    if (this.undoStack.length > MAX_STACK_SIZE) {
      this.undoStack.shift();
    }

    // Any new action invalidates the redo stack
    this.redoStack.length = 0;
  }

  /**
   * Push a command that has already been executed (e.g., by a gizmo drag).
   * Does NOT call cmd.execute(). Clears the redo stack.
   */
  pushExecuted(cmd: ICommand): void {
    this.undoStack.push(cmd);

    if (this.undoStack.length > MAX_STACK_SIZE) {
      this.undoStack.shift();
    }

    this.redoStack.length = 0;
  }

  /** Undo the last command. Returns true if a command was undone. */
  undo(): boolean {
    const cmd = this.undoStack.pop();
    if (!cmd) return false;

    cmd.undo();
    this.redoStack.push(cmd);
    return true;
  }

  /** Redo the last undone command. Returns true if a command was redone. */
  redo(): boolean {
    const cmd = this.redoStack.pop();
    if (!cmd) return false;

    cmd.execute();
    this.undoStack.push(cmd);
    return true;
  }

  /** Check if there are commands to undo. */
  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  /** Check if there are commands to redo. */
  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Clear both stacks. */
  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  /** Get the number of commands in the undo stack (for testing/debugging). */
  get undoSize(): number {
    return this.undoStack.length;
  }

  /** Get the number of commands in the redo stack (for testing/debugging). */
  get redoSize(): number {
    return this.redoStack.length;
  }
}
