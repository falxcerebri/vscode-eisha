/** Sample rates an MP3 stream can carry without resampling. */
const MP3_SAMPLE_RATES = new Set([32000, 44100, 48000]);

const COMMON = ['-hide_banner', '-loglevel', 'error', '-nostdin'];

/**
 * The `file:` prefix makes ffmpeg read the path as a plain file whatever its name
 * looks like (a name such as `concat:a|b` would otherwise select a protocol).
 */
function input(file: string, start: number): string[] {
  const seek = start > 0 ? ['-ss', start.toFixed(3)] : [];
  return [...seek, '-i', `file:${file}`];
}

/** Converts the first sound track to an MP3 stream on stdout, starting at `start` seconds. */
export function audioStreamArgs(file: string, start: number, sampleRate: number): string[] {
  const resample = MP3_SAMPLE_RATES.has(sampleRate) ? [] : ['-ar', '48000'];
  return [
    ...COMMON,
    ...input(file, start),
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
    'pipe:1',
  ];
}

/** Converts the first video track to a fragmented H.264 MP4 stream on stdout, starting at `start` seconds. */
export function videoStreamArgs(file: string, start: number): string[] {
  return [
    ...COMMON,
    ...input(file, start),
    '-map',
    '0:v:0',
    '-an',
    '-sn',
    '-dn',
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
    '-movflags',
    'frag_keyframe+empty_moov+default_base_moof',
    '-frag_duration',
    '500000',
    '-f',
    'mp4',
    'pipe:1',
  ];
}

export function probeArgs(file: string): string[] {
  return ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', `file:${file}`];
}
