# Built-in converter

These files are [FFmpeg](https://ffmpeg.org/) compiled to WebAssembly through
[libav.js](https://github.com/Yahweasel/libav.js). Eisha uses them to convert
sound and video when the `ffmpeg` program is not installed.

| File | What it is |
|---|---|
| `libav-<version>-eisha.js` | libav.js entry file |
| `libav-<version>-eisha.wasm.js` | Loader, with the full license texts at the top |
| `libav-<version>-eisha.wasm.wasm` | FFmpeg and the libraries below, as WebAssembly |
| `VERSION` | The libav.js version the files were built from |

## License

The build contains no GPL or non-free component, so it is under the
**GNU Lesser General Public License, version 2.1 or later**. The rest of Eisha
is under the MIT License; the two are separate works, and these files are loaded
at run time and can be replaced by your own build.

| Component | Version | License |
|---|---|---|
| FFmpeg | 9.0.2 | LGPL 2.1 or later |
| LAME (MP3 encoder) | 3.100 | LGPL 2 or later |
| libvpx (VP8 and VP9) | 1.17.0 | BSD 3-Clause |
| emfiberthreads | 1.3 | 0BSD |
| Emscripten and musl (runtime) | 6.0.5 | MIT |
| libav.js | 6.11.9.0.2 | LGPL 2.1 or later for the build, 0BSD for its own code |

The complete license texts are at the top of `libav-<version>-eisha.wasm.js`.

## What is inside

Only what Eisha needs:

- Readers for MP4/MOV and Matroska/WebM files.
- Sound decoders: AAC, Opus, Vorbis, MP3, AC-3, FLAC, ALAC and PCM.
- Video decoders: VP9 and VP8.
- Encoders: MP3 for sound, VP8 for video.
- Writers for MP3, WebM and MP4.

There is no H.264 or HEVC decoder or encoder. H.264 is only copied from one
container to another.

## Source and rebuilding

Nothing in libav.js or FFmpeg is modified. The exact sources are the libav.js
tag and commit named in [`tools/build-libav.sh`](../../tools/build-libav.sh),
and the FFmpeg, LAME and libvpx releases that libav.js downloads from their
official sites during the build.

To build the files yourself, with Docker and git installed:

```sh
sh tools/build-libav.sh
```

The script lists the parts that are enabled. Change the list to build a variant
with other formats; Eisha loads whatever is in this folder.
