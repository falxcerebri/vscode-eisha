/** Messages between the extension host and the player webview. */

export type TrackKind = 'audio' | 'video';

export interface PlayerSettings {
  seekStep: number;
  largeSeekStep: number;
  speeds: number[];
  autoplay: boolean;
}

export type VideoSource = { mode: 'direct'; src: string } | { mode: 'stream'; mime: string };
export type AudioSource = { mode: 'direct' } | { mode: 'stream'; mime: string };

export type UnplayableReason = 'needsFfmpeg' | 'noVideo' | 'unreadable';

export interface PlayerInit {
  type: 'init';
  video: VideoSource;
  audio: AudioSource;
  /** Seconds, when ffprobe could tell. */
  duration: number | null;
  fps: number;
  startTime: number;
  speed: number;
  volume: number;
  muted: boolean;
  settings: PlayerSettings;
  /** Whether ffmpeg was found, so sound that VS Code cannot decode is converted. */
  ffmpeg: boolean;
  strings: Record<string, string>;
}

export type PlayerCommand =
  | 'togglePlay'
  | 'seekBackward'
  | 'seekForward'
  | 'seekBackwardLarge'
  | 'seekForwardLarge'
  | 'frameBackward'
  | 'frameForward'
  | 'jumpToStart'
  | 'jumpToPercent'
  | 'speedUp'
  | 'speedDown'
  | 'resetSpeed'
  | 'volumeUp'
  | 'volumeDown'
  | 'toggleMute'
  | 'toggleFullscreen';

export type HostMessage =
  | PlayerInit
  | { type: 'unplayable'; reason: UnplayableReason; detail: string; strings: Record<string, string> }
  | { type: 'chunk'; track: TrackKind; gen: number; data: Uint8Array }
  | { type: 'end'; track: TrackKind; gen: number }
  | { type: 'streamError'; track: TrackKind; gen: number; message: string }
  | { type: 'command'; name: PlayerCommand; arg?: number }
  | { type: 'settings'; settings: PlayerSettings };

export type PlayerAction = 'installFfmpeg' | 'checkFfmpeg' | 'reportIssue' | 'openSettings';

export type WebviewMessage =
  | { type: 'ready' }
  /** Start (or restart) converting a track from `time` seconds. */
  | { type: 'stream'; track: TrackKind; gen: number; time: number }
  /** Hold or release the converter while the player has enough buffered. */
  | { type: 'flow'; track: TrackKind; gen: number; paused: boolean }
  | { type: 'state'; time: number; duration: number; speed: number; volume: number; muted: boolean }
  | { type: 'focus'; focused: boolean }
  | { type: 'action'; name: PlayerAction }
  | { type: 'problem'; message: string };
