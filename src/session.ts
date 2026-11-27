import * as path from 'node:path';
import * as vscode from 'vscode';
import { audioStreamArgs, videoStreamArgs } from './core/ffmpeg-args';
import type { MediaInfo } from './core/media-info';
import { STREAM_AUDIO_MIME, STREAM_VIDEO_MIME, planPlayback, planWithoutFfmpeg, type PlaybackPlan } from './core/plan';
import type {
  HostMessage,
  PlayerAction,
  PlayerCommand,
  TrackKind,
  UnplayableReason,
  WebviewMessage,
} from './core/protocol';
import { probe, startStream, type FfmpegTools, type StreamHandle } from './ffmpeg';
import { playerHtml } from './html';
import type { Services } from './services';
import { playerStrings } from './strings';

const DEFAULT_FPS = 30;

const ACTION_COMMANDS: Record<PlayerAction, string> = {
  installFfmpeg: 'eisha.installFfmpeg',
  checkFfmpeg: 'eisha.checkFfmpeg',
  reportIssue: 'eisha.reportIssue',
  openSettings: 'eisha.openSettings',
};

function isTrack(value: unknown): value is TrackKind {
  return value === 'audio' || value === 'video';
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** `mp4: h264 + aac`, for issue reports. */
function describeFormats(info: MediaInfo, extension: string): string {
  const tracks = [info.video?.codec, info.audio?.codec].filter((codec) => codec !== undefined).join(' + ');
  return `${extension.replace('.', '') || 'unknown'}: ${tracks || 'no tracks'}`;
}

/** One open video: its webview and the ffmpeg processes converting for it. */
export class PlayerSession implements vscode.Disposable {
  focused = false;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly streams = new Map<TrackKind, { gen: number; handle: StreamHandle }>();
  private tools: FfmpegTools | null = null;
  private info: MediaInfo | null = null;
  private disposed = false;

  constructor(
    private readonly services: Services,
    private readonly uri: vscode.Uri,
    readonly panel: vscode.WebviewPanel,
    private readonly onFocusChange: () => void,
  ) {
    const extensionUri = services.context.extensionUri;
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(extensionUri, 'dist'),
        vscode.Uri.joinPath(extensionUri, 'media'),
        vscode.Uri.joinPath(uri, '..'),
      ],
    };
    this.disposables.push(
      panel.webview.onDidReceiveMessage((message: WebviewMessage) => this.receive(message)),
      panel.onDidChangeViewState(() => {
        if (!panel.active && this.focused) {
          this.focused = false;
          this.onFocusChange();
        }
      }),
    );
    panel.webview.html = playerHtml(panel.webview, extensionUri);
  }

  dispose(): void {
    this.disposed = true;
    this.stopStreams();
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
  }

  /** Runs a player command, such as a key binding, inside the webview. */
  command(name: PlayerCommand, arg?: number): void {
    this.post({ type: 'command', name, arg });
  }

  pushSettings(): void {
    this.post({ type: 'settings', settings: this.services.settings() });
  }

  /** Starts over, for example after ffmpeg was installed. */
  reload(): void {
    this.stopStreams();
    // The page carries a fresh nonce, so setting it again loads it anew; it then asks for the video.
    this.panel.webview.html = playerHtml(this.panel.webview, this.services.context.extensionUri);
  }

  private post(message: HostMessage): void {
    if (!this.disposed) {
      void this.panel.webview.postMessage(message);
    }
  }

  private receive(message: WebviewMessage): void {
    switch (message.type) {
      case 'ready':
        void this.load();
        break;
      case 'stream':
        if (isTrack(message.track) && isTime(message.time) && Number.isInteger(message.gen)) {
          this.startTrack(message.track, message.gen, message.time);
        }
        break;
      case 'flow': {
        const stream = isTrack(message.track) ? this.streams.get(message.track) : undefined;
        if (stream && stream.gen === message.gen) {
          if (message.paused) {
            stream.handle.pause();
          } else {
            stream.handle.resume();
          }
        }
        break;
      }
      case 'state':
        if (isTime(message.time) && isTime(message.volume) && isTime(message.speed)) {
          void this.services.savePosition(this.uri, message.time, isTime(message.duration) ? message.duration : 0);
          void this.services.savePrefs({
            speed: message.speed,
            volume: Math.min(1, message.volume),
            muted: message.muted === true,
          });
        }
        break;
      case 'focus':
        this.focused = message.focused === true;
        this.onFocusChange();
        break;
      case 'action':
        if (Object.hasOwn(ACTION_COMMANDS, message.name)) {
          void vscode.commands.executeCommand(ACTION_COMMANDS[message.name]);
        }
        break;
      case 'problem':
        this.services.log.warn(`player: ${String(message.message).slice(0, 500)}`);
        break;
    }
  }

  private async load(): Promise<void> {
    const strings = playerStrings();
    const unplayable = (reason: UnplayableReason, detail = ''): void =>
      this.post({ type: 'unplayable', reason, detail, strings });

    // ffmpeg reads from the disk, so a file from another kind of file system is only shown as it is.
    const file = this.uri.scheme === 'file' ? this.uri.fsPath : null;
    const extension = path.extname(this.uri.path);
    this.tools = file ? await this.services.ffmpeg() : null;
    this.info = null;

    let plan: PlaybackPlan | null;
    if (this.tools && file) {
      try {
        this.info = await probe(this.tools, file);
      } catch (error) {
        this.services.log.error(`ffprobe failed: ${error instanceof Error ? error.message : String(error)}`);
        unplayable('unreadable');
        return;
      }
      plan = planPlayback(this.info);
      this.services.lastVideo = describeFormats(this.info, extension);
    } else {
      plan = planWithoutFfmpeg(extension);
    }
    if (this.disposed) {
      return;
    }
    if (!plan) {
      unplayable('needsFfmpeg');
      return;
    }
    if (plan.video === 'none') {
      unplayable('noVideo');
      return;
    }

    const prefs = this.services.startPrefs();
    this.post({
      type: 'init',
      video:
        plan.video === 'direct'
          ? { mode: 'direct', src: this.panel.webview.asWebviewUri(this.uri).toString() }
          : { mode: 'stream', mime: STREAM_VIDEO_MIME },
      // A file without sound needs nothing more than the picture.
      audio: plan.audio === 'stream' ? { mode: 'stream', mime: STREAM_AUDIO_MIME } : { mode: 'direct' },
      duration: this.info?.duration ?? null,
      fps: this.info?.video?.fps ?? DEFAULT_FPS,
      startTime: this.services.startPosition(this.uri),
      speed: prefs.speed,
      volume: prefs.volume,
      muted: prefs.muted,
      settings: this.services.settings(),
      ffmpeg: this.tools !== null,
      strings,
    });
  }

  private startTrack(track: TrackKind, gen: number, time: number): void {
    this.streams.get(track)?.handle.kill();
    this.streams.delete(track);
    if (!this.tools || !this.info || this.uri.scheme !== 'file') {
      return;
    }
    const file = this.uri.fsPath;
    const args =
      track === 'audio' ? audioStreamArgs(file, time, this.info.audio?.sampleRate ?? 0) : videoStreamArgs(file, time);
    const handle = startStream(this.tools, args, {
      onData: (data) => this.post({ type: 'chunk', track, gen, data }),
      onEnd: (error) => {
        if (error === null) {
          this.post({ type: 'end', track, gen });
        } else {
          this.services.log.error(`ffmpeg (${track}) failed: ${error}`);
          this.post({ type: 'streamError', track, gen, message: error.split('\n').pop() ?? error });
        }
      },
    });
    this.streams.set(track, { gen, handle });
  }

  private stopStreams(): void {
    for (const stream of this.streams.values()) {
      stream.handle.kill();
    }
    this.streams.clear();
  }
}
