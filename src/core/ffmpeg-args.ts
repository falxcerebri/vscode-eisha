import type { VideoMethod } from './plan';

/** Sample rates an MP3 stream can carry without resampling. */
const MP3_SAMPLE_RATES = new Set([32000, 44100, 48000]);

// `-y`: the bundled converter's output is a device that already exists as a file.
const COMMON = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y'];

/** Where a conversion reads from and writes to, as ffmpeg names them. */
export interface Endpoints {
  input: string;
  output: string;
}

/**
 * Endpoints for the ffmpeg program: the file itself and stdout. The `file:`
 * prefix makes ffmpeg read the path as a plain file whatever its name looks
 * like (a name such as `concat:a|b` would otherwise select a protocol).
 */
export function fileEndpoints(file: string): Endpoints {
  return { input: `file:${file}`, output: 'pipe:1' };
}

function input(endpoints: Endpoints, start: number): string[] {
  const seek = start > 0 ? ['-ss', start.toFixed(3)] : [];
  return [...seek, '-i', endpoints.input];
}

/** Converts the first sound track to an MP3 stream, starting at `start` seconds. */
export function audioStreamArgs(endpoints: Endpoints, start: number, sampleRate: number): string[] {
  const resample = MP3_SAMPLE_RATES.has(sampleRate) ? [] : ['-ar', '48000'];
  return [
    ...COMMON,
    ...input(endpoints, start),
    '-map',
    '0:a:0',
    '-vn',
    '-sn',
    '-dn',
    '-ac',
    '2',
    ...resample,
    '-c:a',
    'libmp3lame',
    '-b:a',
    '160k',
    // No header frames: the stream is cut into pieces and joined again by the player.
    '-write_xing',
    '0',
    '-id3v2_version',
    '0',
    '-f',
    'mp3',
    endpoints.output,
  ];
}

const FRAGMENTED_MP4 = [
  '-movflags',
  'frag_keyframe+empty_moov+default_base_moof',
  '-frag_duration',
  '500000',
  '-f',
  'mp4',
];

const VIDEO_CODEC: Record<VideoMethod, string[]> = {
  'transcode-h264': [
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-tune',
    'zerolatency',
    '-crf',
    '22',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    // H.264 needs even dimensions.
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-g',
    '60',
    ...FRAGMENTED_MP4,
  ],
  'copy-h264': ['-c:v', 'copy', ...FRAGMENTED_MP4],
  'transcode-vp8': [
    '-c:v',
    'libvpx',
    // Speed over compression: this runs in WebAssembly, on one thread.
    '-deadline',
    'realtime',
    '-cpu-used',
    '8',
    '-b:v',
    '1500k',
    '-pix_fmt',
    'yuv420p',
    // A smaller picture is what lets one WebAssembly thread keep up with playback.
    '-vf',
    "scale=-2:'min(480,ih)'",
    '-g',
    '60',
    '-f',
    'webm',
  ],
  'copy-vp8': ['-c:v', 'copy', '-f', 'webm'],
};

/** Converts the first video track to a stream the player can take in, starting at `start` seconds. */
export function videoStreamArgs(endpoints: Endpoints, start: number, method: VideoMethod): string[] {
  return [
    ...COMMON,
    ...input(endpoints, start),
    '-map',
    '0:v:0',
    '-an',
    '-sn',
    '-dn',
    ...VIDEO_CODEC[method],
    endpoints.output,
  ];
}

export function probeArgs(file: string): string[] {
  return ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', `file:${file}`];
}
