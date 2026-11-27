import * as vscode from 'vscode';
import { rememberPosition, recallPosition, type StoredPosition } from './core/positions';
import type { PlayerSettings } from './core/protocol';
import { clampSpeed, sanitizeSettings } from './core/settings';
import { locateFfmpeg, type FfmpegTools } from './ffmpeg';

const POSITIONS_KEY = 'positions';
const PREFS_KEY = 'prefs';

interface StoredPrefs {
  speed?: number;
  volume?: number;
  muted?: boolean;
}

export interface StartPrefs {
  speed: number;
  volume: number;
  muted: boolean;
}

/** State shared by every open player: the ffmpeg location, the settings and what is remembered between sessions. */
export class Services {
  readonly log: vscode.LogOutputChannel;
  /** Formats of the last opened video, for issue reports. Never its name or path. */
  lastVideo: string | undefined;
  private tools: Promise<FfmpegTools | null> | undefined;

  constructor(readonly context: vscode.ExtensionContext) {
    this.log = vscode.window.createOutputChannel('Eisha', { log: true });
    context.subscriptions.push(this.log);
  }

  private config(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration('eisha');
  }

  ffmpeg(): Promise<FfmpegTools | null> {
    this.tools ??= locateFfmpeg(this.config().get<string>('ffmpegPath', '')).then((tools) => {
      this.log.info(tools ? `ffmpeg found: ${tools.version}` : 'ffmpeg not found');
      return tools;
    });
    return this.tools;
  }

  /** Makes the next call to `ffmpeg()` search again. */
  forgetFfmpeg(): void {
    this.tools = undefined;
  }

  settings(): PlayerSettings {
    const config = this.config();
    return sanitizeSettings({
      seekStep: config.get('seekStep'),
      largeSeekStep: config.get('largeSeekStep'),
      speeds: config.get('speeds'),
      autoplay: config.get('autoplay'),
    });
  }

  startPrefs(): StartPrefs {
    const config = this.config();
    const stored = this.context.globalState.get<StoredPrefs>(PREFS_KEY, {});
    const defaultSpeed = clampSpeed(config.get('defaultSpeed'));
    return {
      speed: config.get<boolean>('rememberSpeed', true) ? clampSpeed(stored.speed, defaultSpeed) : defaultSpeed,
      volume: typeof stored.volume === 'number' ? Math.min(1, Math.max(0, stored.volume)) : 1,
      muted: stored.muted === true,
    };
  }

  savePrefs(prefs: StartPrefs): Thenable<void> {
    return this.context.globalState.update(PREFS_KEY, prefs satisfies StoredPrefs);
  }

  startPosition(uri: vscode.Uri): number {
    if (!this.config().get<boolean>('resumePosition', true)) {
      return 0;
    }
    return recallPosition(this.context.globalState.get<StoredPosition[]>(POSITIONS_KEY, []), uri.toString());
  }

  savePosition(uri: vscode.Uri, time: number, duration: number): Thenable<void> {
    const list = this.context.globalState.get<StoredPosition[]>(POSITIONS_KEY, []);
    return this.context.globalState.update(POSITIONS_KEY, rememberPosition(list, uri.toString(), time, duration));
  }
}
