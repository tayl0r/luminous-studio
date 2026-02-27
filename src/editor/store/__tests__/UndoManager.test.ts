import { describe, it, expect, vi } from "vitest";
import { UndoManager } from "../UndoManager";
import type { ICommand } from "../../commands/ICommand";

describe("UndoManager", () => {
  /** Create a simple mock command that tracks execute/undo calls. */
  function mockCommand(desc = "test"): ICommand & { executeCalls: number; undoCalls: number } {
    const cmd = {
      description: desc,
      executeCalls: 0,
      undoCalls: 0,
      execute() { cmd.executeCalls++; },
      undo() { cmd.undoCalls++; },
    };
    return cmd;
  }

  // ── execute ──────────────────────────────────────────────────────────────

  describe("execute", () => {
    it("calls cmd.execute()", () => {
      const mgr = new UndoManager();
      const cmd = mockCommand();
      mgr.execute(cmd);
      expect(cmd.executeCalls).toBe(1);
    });

    it("pushes the command to the undo stack", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand());
      expect(mgr.undoSize).toBe(1);
      expect(mgr.canUndo()).toBe(true);
    });

    it("clears the redo stack", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand("a"));
      mgr.undo();
      expect(mgr.canRedo()).toBe(true);
      mgr.execute(mockCommand("b"));
      expect(mgr.canRedo()).toBe(false);
      expect(mgr.redoSize).toBe(0);
    });
  });

  // ── pushExecuted ─────────────────────────────────────────────────────────

  describe("pushExecuted", () => {
    it("does NOT call cmd.execute()", () => {
      const mgr = new UndoManager();
      const cmd = mockCommand();
      mgr.pushExecuted(cmd);
      expect(cmd.executeCalls).toBe(0);
    });

    it("pushes the command to the undo stack", () => {
      const mgr = new UndoManager();
      mgr.pushExecuted(mockCommand());
      expect(mgr.undoSize).toBe(1);
    });

    it("clears the redo stack", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand("a"));
      mgr.undo();
      expect(mgr.canRedo()).toBe(true);
      mgr.pushExecuted(mockCommand("b"));
      expect(mgr.canRedo()).toBe(false);
    });
  });

  // ── undo ─────────────────────────────────────────────────────────────────

  describe("undo", () => {
    it("calls cmd.undo()", () => {
      const mgr = new UndoManager();
      const cmd = mockCommand();
      mgr.execute(cmd);
      mgr.undo();
      expect(cmd.undoCalls).toBe(1);
    });

    it("moves the command to the redo stack", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand());
      mgr.undo();
      expect(mgr.undoSize).toBe(0);
      expect(mgr.redoSize).toBe(1);
      expect(mgr.canRedo()).toBe(true);
    });

    it("returns true when a command was undone", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand());
      expect(mgr.undo()).toBe(true);
    });

    it("returns false when the undo stack is empty", () => {
      const mgr = new UndoManager();
      expect(mgr.undo()).toBe(false);
    });

    it("undoes commands in LIFO order", () => {
      const mgr = new UndoManager();
      const order: string[] = [];
      const cmdA = { description: "a", execute() {}, undo() { order.push("a"); } };
      const cmdB = { description: "b", execute() {}, undo() { order.push("b"); } };
      mgr.execute(cmdA);
      mgr.execute(cmdB);
      mgr.undo();
      mgr.undo();
      expect(order).toEqual(["b", "a"]);
    });
  });

  // ── redo ─────────────────────────────────────────────────────────────────

  describe("redo", () => {
    it("calls cmd.execute() on redo", () => {
      const mgr = new UndoManager();
      const cmd = mockCommand();
      mgr.execute(cmd);
      mgr.undo();
      mgr.redo();
      expect(cmd.executeCalls).toBe(2); // once from execute, once from redo
    });

    it("moves the command back to the undo stack", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand());
      mgr.undo();
      mgr.redo();
      expect(mgr.undoSize).toBe(1);
      expect(mgr.redoSize).toBe(0);
    });

    it("returns true when a command was redone", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand());
      mgr.undo();
      expect(mgr.redo()).toBe(true);
    });

    it("returns false when the redo stack is empty", () => {
      const mgr = new UndoManager();
      expect(mgr.redo()).toBe(false);
    });
  });

  // ── redo stack clearing ────────────────────────────────────────────────

  describe("redo stack clearing", () => {
    it("new action after undo clears redo stack", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand("a"));
      mgr.execute(mockCommand("b"));
      mgr.undo(); // undo b
      expect(mgr.redoSize).toBe(1);
      mgr.execute(mockCommand("c")); // new action
      expect(mgr.redoSize).toBe(0);
      expect(mgr.undoSize).toBe(2); // a, c
    });
  });

  // ── max stack size ────────────────────────────────────────────────────

  describe("max stack size", () => {
    it("drops oldest when exceeding 100 commands", () => {
      const mgr = new UndoManager();
      for (let i = 0; i < 105; i++) {
        mgr.execute(mockCommand(`cmd-${i}`));
      }
      expect(mgr.undoSize).toBe(100);
    });

    it("pushExecuted also respects max size", () => {
      const mgr = new UndoManager();
      for (let i = 0; i < 105; i++) {
        mgr.pushExecuted(mockCommand(`cmd-${i}`));
      }
      expect(mgr.undoSize).toBe(100);
    });
  });

  // ── canUndo / canRedo ─────────────────────────────────────────────────

  describe("canUndo / canRedo", () => {
    it("canUndo returns false when empty", () => {
      const mgr = new UndoManager();
      expect(mgr.canUndo()).toBe(false);
    });

    it("canRedo returns false when empty", () => {
      const mgr = new UndoManager();
      expect(mgr.canRedo()).toBe(false);
    });

    it("canUndo returns true after execute", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand());
      expect(mgr.canUndo()).toBe(true);
    });

    it("canRedo returns true after undo", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand());
      mgr.undo();
      expect(mgr.canRedo()).toBe(true);
    });
  });

  // ── clear ─────────────────────────────────────────────────────────────

  describe("clear", () => {
    it("clears both stacks", () => {
      const mgr = new UndoManager();
      mgr.execute(mockCommand("a"));
      mgr.execute(mockCommand("b"));
      mgr.undo();
      expect(mgr.undoSize).toBe(1);
      expect(mgr.redoSize).toBe(1);
      mgr.clear();
      expect(mgr.undoSize).toBe(0);
      expect(mgr.redoSize).toBe(0);
    });
  });

  // ── multiple undo/redo cycles ─────────────────────────────────────────

  describe("multiple undo/redo cycles", () => {
    it("can undo and redo multiple times", () => {
      const mgr = new UndoManager();
      const cmd = mockCommand();
      mgr.execute(cmd);
      mgr.undo();
      mgr.redo();
      mgr.undo();
      mgr.redo();
      expect(cmd.executeCalls).toBe(3); // 1 initial + 2 redo
      expect(cmd.undoCalls).toBe(2);
    });
  });
});
