import type { MediaInfo } from './core/media-info';
import type { Engine, VideoMethod } from './core/plan';

export interface StreamHandle {
  /** Holds the conversion until `resume`, without losing data. */
  pause(): void;
  resume(): void;
  kill(): void;
}

export interface StreamEvents {
  /** Called before any data when the stream begins somewhere else than asked, in seconds. */
  onStart(time: number): void;
  onData(chunk: Uint8Array): void;
  /** `error` is what the converter reported when it failed, `null` when it finished. */
  onEnd(error: string | null): void;
}

export type StreamRequest =
  | { track: 'audio'; file: string; start: number; sampleRate: number }
  | { track: 'video'; file: string; start: number; method: VideoMethod };

/** Something that can tell what is in a video file and convert its tracks while they play. */
export interface Converter {
  readonly engine: Engine;
  /** One line naming the converter and its version, for issue reports. */
  readonly version: string;
  probe(file: string): Promise<MediaInfo>;
  start(request: StreamRequest, events: StreamEvents): StreamHandle;
}
