/*
 * Runs in a worker thread: one conversion (or one look at a file) with the
 * WebAssembly build of FFmpeg that ships with Eisha. The file is read in
 * blocks as FFmpeg asks for them, and the output is passed on as it is written.
 */
import { open, type FileHandle } from 'node:fs/promises';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import {
  BUNDLED_ENDPOINTS,
  type BundledHostMessage,
  type BundledWorkerData,
  type BundledWorkerMessage,
} from './bundled-protocol';
import type { MediaInfo } from './core/media-info';

interface LibAVStream {
  index: number;
  codecpar: number;
  codec_type: number;
  codec_id: number;
  time_base_num: number;
  time_base_den: number;
}

interface LibAVPacket {
  pts?: number;
  ptshi?: number;
  flags?: number;
}

/** The part of libav.js used here. */
interface LibAV {
  AVMEDIA_TYPE_VIDEO: number;
  AVMEDIA_TYPE_AUDIO: number;
  AV_PKT_FLAG_KEY: number;
  EAGAIN: number;
  onblockread?: (name: string, position: number, length: number) => void;
  onwrite?: (name: string, position: number, data: Uint8Array) => void;
  mkblockreaderdev(name: string, size: number): Promise<void>;
  mkstreamwriterdev(name: string): Promise<void>;
  ff_block_reader_dev_send(name: string, position: number, data: Uint8Array | null): Promise<void>;
  ff_init_demuxer_file(name: string): Promise<[number, LibAVStream[]]>;
  avcodec_get_name(codecId: number): Promise<string>;
  AVCodecParameters_width(ptr: number): Promise<number>;
  AVCodecParameters_height(ptr: number): Promise<number>;
  AVCodecParameters_format(ptr: number): Promise<number>;
  AVCodecParameters_profile(ptr: number): Promise<number>;
  AVCodecParameters_sample_rate(ptr: number): Promise<number>;
  AVCodecParameters_ch_layout_nb_channels(ptr: number): Promise<number>;
  AVCodecParameters_framerate_num(ptr: number): Promise<number>;
  AVCodecParameters_framerate_den(ptr: number): Promise<number>;
  AVFormatContext_duration(ptr: number): Promise<number>;
  AVFormatContext_durationhi(ptr: number): Promise<number>;
  AVFormatContext_start_time(ptr: number): Promise<number>;
  AVFormatContext_start_timehi(ptr: number): Promise<number>;
  i64tof64(low: number, high: number): number;
  f64toi64(value: number): [number, number];
  avformat_seek_file_max(context: number, stream: number, low: number, high: number, flags: number): Promise<number>;
  av_packet_alloc(): Promise<number>;
  ff_read_frame_multi(
    context: number,
    packet: number,
    options: { limit: number },
  ): Promise<[number, Record<number, LibAVPacket[]>]>;
  avformat_close_input_js(context: number): Promise<void>;
  ffmpeg(...args: string[]): Promise<number>;
}

interface LibAVModule {
  base?: string;
  LibAV(options: { noworker: boolean; nothreads: boolean }): Promise<LibAV>;
}

/** Bytes handed to FFmpeg per request. Larger than it asks for, to save round trips. */
const BLOCK_SIZE = 256 * 1024;
const LOG_TAIL = 2000;
/** Packets looked at, at most, to find the keyframe a copied track begins with. */
const KEYFRAME_SEARCH_READS = 500;
const KEYFRAME_ALIGN_ROUNDS = 5;
/** A little more than the 3/23 of a second by which ffmpeg may seek early. */
const EARLY_SEEK_MARGIN = 0.14;
// FFmpeg's numbers for the two pixel formats the editor can play directly.
const PIXEL_FORMATS: Record<number, string> = { 0: 'yuv420p', 12: 'yuvj420p' };
// H.264 profiles with more than 8 bits or more colour detail than 4:2:0 (High 10, High 4:2:2, High 4:4:4).
const DEEP_H264_PROFILES = new Set([110, 122, 244]);
const DIRECT_EXTENSIONS = new Set(['.mp4', '.m4v', '.mov']);

const data = workerData as BundledWorkerData;
const port = parentPort;
const send = (message: BundledWorkerMessage, transfer: ArrayBuffer[] = []): void =>
  port?.postMessage(message, transfer);

// FFmpeg reports problems on the console; keep the end of it for the error message.
let log = '';
const keep = (...parts: unknown[]): void => {
  log = `${log}${parts.map(String).join(' ')}\n`.slice(-LOG_TAIL);
};
console.log = keep;
console.error = keep;
console.warn = keep;

// While paused, reads are not answered, which makes FFmpeg wait.
let resume: (() => void) | null = null;
let paused: Promise<void> | null = null;
port?.on('message', (message: BundledHostMessage) => {
  if (message.type === 'pause' && !paused) {
    paused = new Promise((resolve) => (resume = resolve));
  } else if (message.type === 'resume' && resume) {
    resume();
    resume = null;
    paused = null;
  }
});

async function load(): Promise<LibAV> {
  // Loaded at run time from the extension's folder; the bundler must leave it alone.
  const requireFromHere = createRequire(__filename);
  const libavModule = requireFromHere(path.join(data.libavDir, data.entry)) as LibAVModule;
  libavModule.base = data.libavDir;
  return libavModule.LibAV({ noworker: true, nothreads: true });
}

async function openInput(libav: LibAV, file: string): Promise<FileHandle> {
  const handle = await open(file, 'r');
  const { size } = await handle.stat();
  await libav.mkblockreaderdev(BUNDLED_ENDPOINTS.input, size);
  libav.onblockread = (name, position, length) => {
    void (async () => {
      if (paused) {
        await paused;
      }
      const block = new Uint8Array(Math.max(length, BLOCK_SIZE));
      const { bytesRead } = await handle.read(block, 0, block.byteLength, position);
      await libav.ff_block_reader_dev_send(name, position, bytesRead > 0 ? block.subarray(0, bytesRead) : null);
    })();
  };
  return handle;
}

async function probe(libav: LibAV, file: string): Promise<MediaInfo> {
  const [context, streams] = await libav.ff_init_demuxer_file(BUNDLED_ENDPOINTS.input);
  const video = streams.find((stream) => stream.codec_type === libav.AVMEDIA_TYPE_VIDEO);
  const audio = streams.find((stream) => stream.codec_type === libav.AVMEDIA_TYPE_AUDIO);
  const micros = libav.i64tof64(
    await libav.AVFormatContext_duration(context),
    await libav.AVFormatContext_durationhi(context),
  );

  let videoInfo: MediaInfo['video'] = null;
  if (video) {
    const num = await libav.AVCodecParameters_framerate_num(video.codecpar);
    const den = await libav.AVCodecParameters_framerate_den(video.codecpar);
    const format = await libav.AVCodecParameters_format(video.codecpar);
    const codec = await libav.avcodec_get_name(video.codec_id);
    let pixelFormat = PIXEL_FORMATS[format] ?? `format-${format}`;
    if (format < 0 && codec === 'h264') {
      // Not known before decoding; the profile tells the two cases apart.
      const profile = await libav.AVCodecParameters_profile(video.codecpar);
      pixelFormat = DEEP_H264_PROFILES.has(profile) ? 'high-bit-depth' : 'yuv420p';
    }
    videoInfo = {
      codec,
      width: await libav.AVCodecParameters_width(video.codecpar),
      height: await libav.AVCodecParameters_height(video.codecpar),
      fps: num > 0 && den > 0 ? num / den : 30,
      pixelFormat,
    };
  }
  return {
    // FFmpeg's names for the two container families, judged by the file extension.
    container: DIRECT_EXTENSIONS.has(path.extname(file).toLowerCase()) ? ['mov', 'mp4'] : ['matroska', 'webm'],
    duration: micros > 0 ? micros / 1_000_000 : null,
    video: videoInfo,
    audio: audio
      ? {
          codec: await libav.avcodec_get_name(audio.codec_id),
          sampleRate: await libav.AVCodecParameters_sample_rate(audio.codecpar),
          channels: await libav.AVCodecParameters_ch_layout_nb_channels(audio.codecpar),
        }
      : null,
  };
}

/** The last video keyframe at or before `time`, in seconds from the start of the file. */
async function keyframeAt(
  libav: LibAV,
  context: number,
  video: LibAVStream,
  fileStart: number,
  time: number,
): Promise<number | null> {
  const [low, high] = libav.f64toi64(Math.round((time + fileStart) * 1_000_000));
  if ((await libav.avformat_seek_file_max(context, -1, low, high, 0)) < 0) {
    return null;
  }
  const packet = await libav.av_packet_alloc();
  for (let reads = 0; reads < KEYFRAME_SEARCH_READS; reads++) {
    const [result, packets] = await libav.ff_read_frame_multi(context, packet, { limit: 1 });
    for (const found of packets[video.index] ?? []) {
      if (found.pts !== undefined && ((found.flags ?? 0) & libav.AV_PKT_FLAG_KEY) !== 0) {
        const seconds = (libav.i64tof64(found.pts, found.ptshi ?? 0) * video.time_base_num) / video.time_base_den;
        return Math.max(0, seconds - fileStart);
      }
    }
    if (result !== -libav.EAGAIN && result !== 0) {
      break;
    }
  }
  return null;
}

/**
 * Finds where a copied video track will begin when asked to start at `time`.
 * A copied track can only begin at a keyframe, and its timestamps are written
 * from zero, so the player has to be told the real position.
 *
 * `seek` is the position to pass to ffmpeg so that it begins at exactly that
 * keyframe. ffmpeg seeks a fraction of a second early when the video has
 * reordered frames; a position just far enough past the keyframe lands on the
 * same keyframe either way.
 */
async function alignToKeyframe(libav: LibAV, time: number): Promise<{ begins: number; seek: number }> {
  const [context, streams] = await libav.ff_init_demuxer_file(BUNDLED_ENDPOINTS.input);
  try {
    const video = streams.find((stream) => stream.codec_type === libav.AVMEDIA_TYPE_VIDEO);
    if (!video || time <= 0) {
      return { begins: 0, seek: 0 };
    }
    const fileStart = Math.max(
      0,
      libav.i64tof64(
        await libav.AVFormatContext_start_time(context),
        await libav.AVFormatContext_start_timehi(context),
      ) / 1_000_000,
    );
    let begins = await keyframeAt(libav, context, video, fileStart, time);
    for (let round = 0; begins !== null && round < KEYFRAME_ALIGN_ROUNDS; round++) {
      const seek = begins + EARLY_SEEK_MARGIN;
      // Another keyframe may sit inside the margin; then that one is where it begins.
      const again = await keyframeAt(libav, context, video, fileStart, seek);
      if (again === null || Math.abs(again - begins) < 0.0005) {
        return { begins, seek };
      }
      begins = again;
    }
    return { begins: begins ?? time, seek: (begins ?? time) + EARLY_SEEK_MARGIN };
  } finally {
    await libav.avformat_close_input_js(context);
  }
}

/** Replaces the position after `-ss`, or drops the option for the start of the file. */
function withSeek(args: string[], seek: number): string[] {
  const at = args.indexOf('-ss');
  if (at === -1) {
    return args;
  }
  const position = seek > 0 ? ['-ss', seek.toFixed(3)] : [];
  return [...args.slice(0, at), ...position, ...args.slice(at + 2)];
}

async function main(): Promise<void> {
  const libav = await load();
  const handle = await openInput(libav, data.task.file);
  try {
    if (data.task.kind === 'probe') {
      send({ type: 'probe', info: await probe(libav, data.task.file) });
      return;
    }
    let args = data.task.args;
    if (data.task.keyframeBefore !== undefined) {
      const aligned = await alignToKeyframe(libav, data.task.keyframeBefore);
      args = withSeek(args, aligned.seek);
      send({ type: 'began', time: aligned.begins });
    }
    await libav.mkstreamwriterdev(BUNDLED_ENDPOINTS.output);
    libav.onwrite = (_name, _position, chunk) => {
      // A copy with its own buffer, which is then handed over without another copy.
      const copy = new Uint8Array(chunk);
      send({ type: 'data', data: copy }, [copy.buffer]);
    };
    const code = await libav.ffmpeg(...args);
    send({ type: 'end', code, log: log.trim() });
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  send({ type: 'error', message: `${error instanceof Error ? error.message : String(error)}\n${log}`.trim() });
});
