import * as vscode from 'vscode';
import type { PlayerCommand, PlayerInspection } from './core/protocol';
import type { Services } from './services';
import { PlayerSession } from './session';

export const VIEW_TYPE = 'eisha.player';
const FOCUS_CONTEXT = 'eisha.playerFocused';

/** Opens videos in the player and keeps track of which player the key bindings apply to. */
export class PlayerProvider implements vscode.CustomReadonlyEditorProvider {
  private readonly sessions = new Set<PlayerSession>();
  private lastActive: PlayerSession | undefined;

  constructor(private readonly services: Services) {}

  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return { uri, dispose: () => undefined };
  }

  resolveCustomEditor(document: vscode.CustomDocument, panel: vscode.WebviewPanel): void {
    const session = new PlayerSession(this.services, document.uri, panel, () => this.updateFocus());
    this.sessions.add(session);
    this.lastActive = session;
    panel.onDidChangeViewState(() => {
      if (panel.active) {
        this.lastActive = session;
      }
    });
    panel.onDidDispose(() => {
      session.dispose();
      this.sessions.delete(session);
      if (this.lastActive === session) {
        this.lastActive = undefined;
      }
      this.updateFocus();
    });
  }

  /** Sends a command to the player that has the keyboard, or else the one used last. */
  command(name: PlayerCommand, arg?: number): void {
    const target = [...this.sessions].find((s) => s.focused) ?? this.lastActive;
    target?.command(name, arg);
  }

  /** The state of the player used last, for the tests. */
  inspect(): Promise<PlayerInspection> | undefined {
    return this.lastActive?.inspect();
  }

  pushSettings(): void {
    for (const session of this.sessions) {
      session.pushSettings();
    }
  }

  reloadAll(): void {
    for (const session of this.sessions) {
      session.reload();
    }
  }

  dispose(): void {
    for (const session of this.sessions) {
      session.dispose();
    }
    this.sessions.clear();
  }

  // The single-letter key bindings must only apply while a player has the keyboard.
  private updateFocus(): void {
    const focused = [...this.sessions].some((s) => s.focused);
    void vscode.commands.executeCommand('setContext', FOCUS_CONTEXT, focused);
  }
}
