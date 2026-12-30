import * as vscode from 'vscode';
import { rememberPosition, recallPosition, type StoredPosition } from './core/positions';
import type { PlayerSettings } from './core/protocol';
import { clampSpeed, sanitizeSettings } from './core/settings';
import { BundledConverter } from './bundled';
import type { Converter } from './converter';
import { FfmpegConverter } from './ffmpeg';

const POSITIONS_KEY = 'positions';
const PREFS_KEY = 'prefs';
const OPEN_VIDEOS_KEY = 'openVideos';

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
  private installed: Promise<FfmpegConverter | null> | undefined;
  private bundled: Promise<BundledConverter | null> | undefined;

  constructor(readonly context: vscode.ExtensionContext) {
    this.log = vscode.window.createOutputChannel('Eisha', { log: true });
    context.subscriptions.push(this.log);
  }

  private config(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration('eisha');
  }

  /** The ffmpeg installed on this machine, if any. */
  ffmpeg(): Promise<FfmpegConverter | null> {
    this.installed ??= FfmpegConverter.locate(this.config().get<string>('ffmpegPath', '')).then((found) => {
      this.log.info(found ? `ffmpeg found: ${found.version}` : 'ffmpeg not found; using the built-in converter');
      return found;
    });
    return this.installed;
  }

  /** The installed ffmpeg when there is one, otherwise the converter that ships with Eisha. */
  async converter(): Promise<Converter | null> {
    const installed = await this.ffmpeg();
    if (installed) {
      return installed;
    }
    this.bundled ??= BundledConverter.locate(this.context.extensionPath);
    return this.bundled;
  }

  /** Makes the next call to `ffmpeg()` search again. */
  forgetFfmpeg(): void {
    this.installed = undefined;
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

  /** Whether a video opens in an editor tab or in a window of its own. */
  openIn(): 'tab' | 'newWindow' {
    return this.config().get<string>('openIn') === 'newWindow' ? 'newWindow' : 'tab';
  }

  /** The videos that were open in this workspace when it was last noted. */
  openVideos(): string[] {
    const stored = this.context.workspaceState.get<unknown>(OPEN_VIDEOS_KEY, []);
    return Array.isArray(stored) ? stored.filter((uri): uri is string => typeof uri === 'string') : [];
  }

  noteOpenVideos(uris: string[]): Thenable<void> {
    return this.context.workspaceState.update(OPEN_VIDEOS_KEY, uris);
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
