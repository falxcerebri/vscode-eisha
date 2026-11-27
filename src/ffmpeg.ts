import { execFile, spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import * as path from 'node:path';
import type { Converter, StreamEvents, StreamHandle, StreamRequest } from './converter';
import { audioStreamArgs, fileEndpoints, probeArgs, videoStreamArgs } from './core/ffmpeg-args';
import { commonFfmpegFolders } from './core/install-help';
import { parseProbeOutput, type MediaInfo } from './core/media-info';

const EXE = process.platform === 'win32' ? '.exe' : '';
const STDERR_TAIL = 2000;

function run(file: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr.trim() || error.message));
        } else {
          resolve(stdout);
        }
      },
    );
  });
}

async function isExecutable(file: string): Promise<boolean> {
  try {
    await access(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** The ffmpeg and ffprobe programs installed on the machine. Arguments are passed as arrays, never through a shell. */
export class FfmpegConverter implements Converter {
  readonly engine = 'ffmpeg';

  private constructor(
    readonly ffmpeg: string,
    private readonly ffprobe: string,
    readonly version: string,
  ) {}

  /** Checks one candidate: both programs must exist and ffmpeg must answer. */
  private static async inspect(ffmpeg: string): Promise<FfmpegConverter | null> {
    const ffprobe = path.join(path.dirname(ffmpeg), `ffprobe${EXE}`);
    if (!(await isExecutable(ffmpeg)) || !(await isExecutable(ffprobe))) {
      return null;
    }
    try {
      const output = await run(ffmpeg, ['-hide_banner', '-version'], 5000);
      return new FfmpegConverter(ffmpeg, ffprobe, output.split(/\r?\n/, 1)[0] ?? 'ffmpeg');
    } catch {
      return null;
    }
  }

  /** Looks at the configured path first, then PATH, then the folders package managers install into. */
  static async locate(configuredPath: string): Promise<FfmpegConverter | null> {
    if (configuredPath.trim() !== '') {
      return FfmpegConverter.inspect(configuredPath.trim());
    }
    const folders = [
      ...(process.env.PATH ?? '').split(path.delimiter),
      ...commonFfmpegFolders(process.platform, process.env),
    ].filter((folder) => folder !== '' && path.isAbsolute(folder));

    for (const folder of new Set(folders)) {
      const found = await FfmpegConverter.inspect(path.join(folder, `ffmpeg${EXE}`));
      if (found) {
        return found;
      }
    }
    return null;
  }

  async probe(file: string): Promise<MediaInfo> {
    return parseProbeOutput(await run(this.ffprobe, probeArgs(file), 15000));
  }

  start(request: StreamRequest, events: StreamEvents): StreamHandle {
    const endpoints = fileEndpoints(request.file);
    const args =
      request.track === 'audio'
        ? audioStreamArgs(endpoints, request.start, request.sampleRate)
        : videoStreamArgs(endpoints, request.start, request.method);
    const child = spawn(this.ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stderr = '';
    let killed = false;
    let finished = false;

    const finish = (error: string | null): void => {
      if (!finished && !killed) {
        finished = true;
        events.onEnd(error);
      }
    };

    child.stdout.on('data', (chunk: Buffer) => {
      if (!killed) {
        // A copy: the chunk may be a view into a larger pooled buffer.
        events.onData(new Uint8Array(chunk));
      }
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-STDERR_TAIL);
    });
    child.on('error', (error) => finish(error.message));
    child.on('close', (code) => finish(code === 0 ? null : stderr.trim() || `ffmpeg exited with code ${code}`));

    return {
      // ffmpeg waits by itself once nobody reads its output.
      pause: () => child.stdout.pause(),
      resume: () => child.stdout.resume(),
      kill: () => {
        killed = true;
        child.kill('SIGKILL');
      },
    };
  }
}
