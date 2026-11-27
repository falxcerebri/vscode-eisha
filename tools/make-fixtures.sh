#!/usr/bin/env bash
# Regenerates the short videos the integration tests play. Needs ffmpeg with
# libx264, libvpx and libopus. The results are committed, so this only has to
# run when a fixture is added or changed.
set -euo pipefail

out="$(cd "$(dirname "$0")/.." && pwd)/test/fixtures"
mkdir -p "$out"

# A counting test card and a tone: enough to tell that picture and sound move.
picture=(-f lavfi -i 'testsrc=size=320x180:rate=24')
sound=(-f lavfi -i 'sine=frequency=440:sample_rate=44100')
common=(-hide_banner -loglevel error -y -t 8 -map_metadata -1 -fflags +bitexact -flags:v +bitexact -flags:a +bitexact)

# H.264 picture with AAC sound: the picture plays as it is, the sound is converted.
ffmpeg "${picture[@]}" "${sound[@]}" "${common[@]}" \
  -c:v libx264 -preset veryslow -crf 32 -pix_fmt yuv420p -g 24 \
  -c:a aac -b:a 48k -movflags +faststart "$out/h264-aac.mp4"

# The same tracks in a Matroska file, which the editor cannot open by itself.
ffmpeg -hide_banner -loglevel error -y -i "$out/h264-aac.mp4" \
  -map_metadata -1 -fflags +bitexact -c copy "$out/h264-aac.mkv"

# VP9 picture with Opus sound: both are converted.
ffmpeg "${picture[@]}" "${sound[@]}" "${common[@]}" \
  -c:v libvpx-vp9 -crf 40 -b:v 0 -g 24 -pix_fmt yuv420p \
  -c:a libopus -b:a 32k -ar 48000 "$out/vp9-opus.webm"

ls -l "$out"
