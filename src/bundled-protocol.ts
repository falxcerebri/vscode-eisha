import type { MediaInfo } from './core/media-info';

/** What a converter thread is started to do. */
export type BundledTask =
  | { kind: 'probe'; file: string }
  | {
      kind: 'convert';
      file: string;
      args: string[];
      /**
       * Set for a track that is copied, not re-encoded: such a track can only
       * begin at a keyframe, so the worker reports where it really begins.
       */
      keyframeBefore?: number;
    };

export interface BundledWorkerData {
  /** Folder holding the libav.js files. */
  libavDir: string;
  /** Name of the libav.js entry file in that folder. */
  entry: string;
  task: BundledTask;
}

export type BundledWorkerMessage =
  | { type: 'began'; time: number }
  | { type: 'data'; data: Uint8Array }
  | { type: 'probe'; info: MediaInfo }
  | { type: 'end'; code: number; log: string }
  | { type: 'error'; message: string };

export type BundledHostMessage = { type: 'pause' } | { type: 'resume' };

/** Names the conversion reads from and writes to inside the converter's own file system. */
export const BUNDLED_ENDPOINTS = { input: 'input', output: 'output' };
