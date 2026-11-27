#!/bin/sh
# Builds the WebAssembly converter that Eisha falls back to when ffmpeg is not
# installed, and copies it to vendor/libav/.
#
# It is FFmpeg, built through libav.js with only the parts Eisha uses and
# without any GPL component, so the result is under the LGPL 2.1 or later.
# See vendor/libav/README.md for what is inside and where its source is.
#
# Needs Docker and git. Takes about half an hour the first time.
set -eu

LIBAVJS_TAG=v6.11.9.0.2
LIBAVJS_COMMIT=2baa971a01bdea4545c1c7e4d42855a33d5b8cc2
VARIANT=eisha
IMAGE=eisha-libav-build

# Sound: decoders for what VS Code cannot play (AAC, Opus) and what may sit in a
# container it cannot open (Vorbis, MP3, AC-3, FLAC, ALAC, PCM), and the MP3 encoder.
# Picture: VP9 and VP8 decoders and the VP8 encoder. H.264 is only copied, never decoded.
FRAGMENTS='[
  "avformat", "avcodec", "avfilter", "swresample", "swscale", "cli",
  "demuxer-mp4", "demuxer-webm", "muxer-mp3", "muxer-webm", "muxer-mp4",
  "parser-aac", "decoder-aac",
  "parser-opus", "decoder-opus",
  "parser-vorbis", "decoder-vorbis",
  "parser-mpegaudio", "decoder-mp3",
  "parser-ac3", "decoder-ac3",
  "parser-flac", "decoder-flac",
  "decoder-alac",
  "decoder-pcm_s16le", "decoder-pcm_s24le", "decoder-pcm_f32le",
  "encoder-libmp3lame",
  "libvpx", "parser-vp9", "decoder-libvpx_vp9", "parser-vp8", "decoder-vp8", "encoder-libvpx_vp8",
  "parser-h264",
  "filter-aresample", "filter-aformat", "filter-anull",
  "filter-scale", "filter-format", "filter-null"
]'

root=$(cd "$(dirname "$0")/.." && pwd)
work="$root/.libav-build"
src="$work/libav.js"

mkdir -p "$work"
if [ ! -d "$src" ]; then
  git clone --depth 1 --branch "$LIBAVJS_TAG" https://github.com/Yahweasel/libav.js.git "$src"
fi
actual=$(git -C "$src" rev-parse HEAD)
if [ "$actual" != "$LIBAVJS_COMMIT" ]; then
  echo "libav.js is at $actual, expected $LIBAVJS_COMMIT" >&2
  exit 1
fi

docker build -t "$IMAGE" -f "$root/tools/libav.Dockerfile" "$root/tools"

fragments=$(printf '%s' "$FRAGMENTS" | tr -d '\n')
docker run --rm \
  -u "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$src:/src" -w /src \
  "$IMAGE" \
  sh -c "cd configs && node mkconfig.js $VARIANT '$fragments' && cd .. && make build-$VARIANT -j$(nproc)"

out="$root/vendor/libav"
mkdir -p "$out"
version=$(ls "$src/dist" | sed -n "s/^libav-\(.*\)-$VARIANT\.wasm\.wasm$/\1/p")
# The entry file looks for the other two by these names.
rm -f "$out"/libav-*
for suffix in js wasm.js wasm.wasm; do
  cp "$src/dist/libav-$version-$VARIANT.$suffix" "$out/"
done
printf '%s\n' "$version" > "$out/VERSION"
ls -l "$out"
