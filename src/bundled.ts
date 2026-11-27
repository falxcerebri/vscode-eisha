import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { Worker } from 'node:worker_threads';
import {
  BUNDLED_ENDPOINTS,
  type BundledHostMessage,
  type BundledTask,
  type BundledWorkerData,
  type BundledWorkerMessage,
} from './bundled-protocol';
import type { Converter, StreamEvents, StreamHandle, StreamRequest } from './converter';
import { audioStreamArgs, videoStreamArgs } from './core/ffmpeg-args';
import type { MediaInfo } from './core/media-info';

const VARIANT = 'eisha';
const PROBE_TIMEOUT_MS = 20000;

/**
 * The converter that ships with Eisha: FFmpeg compiled to WebAssembly with the
 * few formats needed here. Slower than the ffmpeg program, but always there.
 * Each conversion runs in its own thread, so stopping one is just ending the thread.
 */
export class BundledConverter implements Converter {
  readonly engine = 'bundled';

  private constructor(
    private readonly workerFile: string,
    private readonly libavDir: string,
    private readonly entry: string,
    readonly version: string,
  ) {}

  /** `null` when the converter files are not part of this installation. */
  static async locate(extensionPath: string): Promise<BundledConverter | null> {
    const libavDir = path.join(extensionPath, 'vendor', 'libav');
    try {
      const version = (await readFile(path.join(libavDir, 'VERSION'), 'utf8')).trim();
      return new BundledConverter(
        path.join(extensionPath, 'dist', 'bundled-worker.js'),
        libavDir,
        `libav-${version}-${VARIANT}.js`,
        `built-in converter (libav.js ${version})`,
      );
    } catch {
      return null;
    }
  }

  private worker(task: BundledTask): Worker {
    const workerData: BundledWorkerData = { libavDir: this.libavDir, entry: this.entry, task };
    return new Worker(this.workerFile, { workerData, stdout: true, stderr: true });
  }

  probe(file: string): Promise<MediaInfo> {
    return new Promise((resolve, reject) => {
      const worker = this.worker({ kind: 'probe', file });
      const timer = setTimeout(() => finish(new Error('the converter did not answer in time')), PROBE_TIMEOUT_MS);
      const finish = (result: MediaInfo | Error): void => {
        clearTimeout(timer);
        void worker.terminate();
        if (result instanceof Error) {
          reject(result);
        } else {
          resolve(result);
        }
      };
      worker.on('message', (message: BundledWorkerMessage) => {
        if (message.type === 'probe') {
          finish(message.info);
        } else if (message.type === 'error') {
          finish(new Error(message.message));
        }
      });
      worker.on('error', finish);
    });
  }

  start(request: StreamRequest, events: StreamEvents): StreamHandle {
    const args =
      request.track === 'audio'
        ? audioStreamArgs(BUNDLED_ENDPOINTS, request.start, request.sampleRate)
        : videoStreamArgs(BUNDLED_ENDPOINTS, request.start, request.method);
    const copied = request.track === 'video' && request.method.startsWith('copy-');
    const worker = this.worker({
      kind: 'convert',
      file: request.file,
      args,
      keyframeBefore: copied ? request.start : undefined,
    });
    let done = false;

    const finish = (error: string | null): void => {
      if (!done) {
        done = true;
        void worker.terminate();
        events.onEnd(error);
      }
    };
    const tell = (message: BundledHostMessage): void => {
      if (!done) {
        worker.postMessage(message);
      }
    };

    worker.on('message', (message: BundledWorkerMessage) => {
      if (done) {
        return;
      }
      if (message.type === 'began') {
        events.onStart(message.time);
      } else if (message.type === 'data') {
        events.onData(message.data);
      } else if (message.type === 'end') {
        finish(message.code === 0 ? null : message.log || `the converter stopped with code ${message.code}`);
      } else if (message.type === 'error') {
        finish(message.message);
      }
    });
    worker.on('error', (error) => finish(error.message));

    return {
      pause: () => tell({ type: 'pause' }),
      resume: () => tell({ type: 'resume' }),
      kill: () => {
        done = true;
        void worker.terminate();
      },
    };
  }
}
