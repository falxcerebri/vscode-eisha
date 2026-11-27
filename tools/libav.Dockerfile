# The toolchain that compiles the bundled converter to WebAssembly.
# The version is the one libav.js itself is built and tested with.
FROM emscripten/emsdk:6.0.5

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends pkg-config m4 \
  && rm -rf /var/lib/apt/lists/*
