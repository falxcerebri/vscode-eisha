import { execFile, spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import * as path from 'node:path';
import { probeArgs } from './core/ffmpeg-args';
import { commonFfmpegFolders } from './core/install-help';
import { parseProbeOutput, type MediaInfo } from './core/media-info';

export interface FfmpegTools {
  ffmpeg: string;
  ffprobe: string;
  /** First line of `ffmpeg -version`. */
  version: string;
}

const EXE = process.platform === 'win32' ? '.exe' : '';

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

/** Checks one candidate: both programs must exist and ffmpeg must answer. */
async function inspect(ffmpeg: string): Promise<FfmpegTools | null> {
  const ffprobe = path.join(path.dirname(ffmpeg), `ffprobe${EXE}`);
  if (!(await isExecutable(ffmpeg)) || !(await isExecutable(ffprobe))) {
    return null;
  }
  try {
    const output = await run(ffmpeg, ['-hide_banner', '-version'], 5000);
    return { ffmpeg, ffprobe, version: output.split(/\r?\n/, 1)[0] ?? '' };
  } catch {
    return null;
  }
}

/**
 * Finds ffmpeg and ffprobe: the configured path first, then PATH, then the
 * folders package managers install into.
 */
export async function locateFfmpeg(configuredPath: string): Promise<FfmpegTools | null> {
  if (configuredPath.trim() !== '') {
    return inspect(configuredPath.trim());
  }
  const folders = [
    ...(process.env.PATH ?? '').split(path.delimiter),
    ...commonFfmpegFolders(process.platform, process.env),
  ].filter((folder) => folder !== '' && path.isAbsolute(folder));

  for (const folder of new Set(folders)) {
    const tools = await inspect(path.join(folder, `ffmpeg${EXE}`));
    if (tools) {
      return tools;
    }
  }
  return null;
}

export async function probe(tools: FfmpegTools, file: string): Promise<MediaInfo> {
  return parseProbeOutput(await run(tools.ffprobe, probeArgs(file), 15000));
}

export interface StreamHandle {
  /** Stops reading the converter's output; ffmpeg then waits by itself. */
  pause(): void;
  resume(): void;
  kill(): void;
}

export interface StreamEvents {
  onData(chunk: Uint8Array): void;
  /** `error` is the end of ffmpeg's error output when it failed, `null` when it finished. */
  onEnd(error: string | null): void;
}

const STDERR_TAIL = 2000;

/** Runs ffmpeg with its output on stdout. Arguments are passed as an array, never through a shell. */
export function startStream(tools: FfmpegTools, args: string[], events: StreamEvents): StreamHandle {
  const child = spawn(tools.ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let stderr = '';
  let killed = false;
  let finished = false;

  const finish = (error: string | null): void => {
    if (finished || killed) {
      return;
    }
    finished = true;
    events.onEnd(error);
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
    pause: () => child.stdout.pause(),
    resume: () => child.stdout.resume(),
    kill: () => {
      killed = true;
      child.kill('SIGKILL');
    },
  };
}
