import type { TrackKind, WebviewMessage } from '../core/protocol';

export interface TrackOptions {
  kind: TrackKind;
  element: HTMLMediaElement;
  mime: string;
  /** Seconds, when known. */
  duration: number | null;
  /** Seconds before the wanted time to start converting from, so that the wanted time is surely covered. */
  lead: number;
  /** How far past the buffered end a time still counts as "arriving soon". */
  slack: number;
  /** Seconds buffered ahead at which the converter is held, and at which it is released again. */
  high: number;
  low: number;
  /** The stream carries no timestamps (MP3), so pieces are placed one after another. */
  sequence: boolean;
  /** Seconds by which the converted data starts late, such as an encoder's lead-in; it is placed that much earlier. */
  delay: number;
  post(message: WebviewMessage): void;
  /** The playback position everything follows. */
  clock(): number;
  onError(message: string): void;
}

const MAX_QUEUED_BYTES = 4 * 1024 * 1024;
/** Played data is dropped once it is this far behind, to stay inside the browser's buffer limit. */
const KEEP_BEHIND = 30;

/**
 * One track that ffmpeg converts while it plays. Pieces arrive from the
 * extension host and are fed to the media element through Media Source
 * Extensions. A seek outside what has arrived restarts the conversion there.
 */
export class StreamTrack {
  private readonly source = new MediaSource();
  private buffer: SourceBuffer | null = null;
  private queue: Uint8Array[] = [];
  private queuedBytes = 0;
  private gen = 0;
  /** Where the data of the current conversion begins. */
  private start = 0;
  private pendingStart: number | null = null;
  private needsClear = false;
  private needsOffset = false;
  private held = false;
  private ended = false;
  private failed = false;

  constructor(private readonly options: TrackOptions) {
    options.element.src = URL.createObjectURL(this.source);
    this.source.addEventListener(
      'sourceopen',
      () => {
        try {
          this.buffer = this.source.addSourceBuffer(options.mime);
          if (options.sequence) {
            this.buffer.mode = 'sequence';
          }
          if (options.duration !== null) {
            this.source.duration = options.duration;
          }
          this.buffer.addEventListener('updateend', () => this.pump());
          this.buffer.addEventListener('error', () => this.fail(this.gen, 'the player rejected the converted data'));
        } catch (error) {
          this.fail(this.gen, error instanceof Error ? error.message : String(error));
          return;
        }
        if (this.pendingStart !== null) {
          const time = this.pendingStart;
          this.pendingStart = null;
          this.restart(time);
        }
      },
      { once: true },
    );
  }

  /** Makes sure the data around `time` is there or on its way. */
  ensure(time: number): void {
    if (this.failed || this.covers(time)) {
      return;
    }
    this.restart(time);
  }

  /** Whether `span` seconds from `time` can be played now. */
  has(time: number, span: number): boolean {
    const ranges = this.options.element.buffered;
    for (let i = 0; i < ranges.length; i++) {
      if (time >= ranges.start(i) - 0.05 && time + span <= ranges.end(i)) {
        return true;
      }
    }
    return false;
  }

  /** The track has ended before `time`: there is nothing to wait for. */
  exhausted(time: number): boolean {
    return this.failed || (this.ended && this.queue.length === 0 && time >= this.bufferedEnd() - 0.3);
  }

  /** The conversion begins at `time`, for example at a keyframe before the wanted position. */
  began(gen: number, time: number): void {
    if (gen === this.gen) {
      this.start = time;
      this.needsOffset = true;
    }
  }

  push(gen: number, data: Uint8Array): void {
    if (gen !== this.gen) {
      return;
    }
    this.queue.push(data);
    this.queuedBytes += data.byteLength;
    this.pump();
  }

  finish(gen: number): void {
    if (gen === this.gen) {
      this.ended = true;
      this.pump();
    }
  }

  fail(gen: number, message: string): void {
    if (gen === this.gen && !this.failed) {
      this.failed = true;
      this.options.onError(message);
    }
  }

  /** Called regularly while the page is open. */
  tick(): void {
    this.pump();
  }

  private covers(time: number): boolean {
    if (this.gen === 0 || this.pendingStart !== null) {
      return this.pendingStart !== null && Math.abs(this.pendingStart - time) < 0.05;
    }
    if (time < this.start - 0.05) {
      return false;
    }
    return this.ended || time <= this.bufferedEnd() + this.options.slack;
  }

  private bufferedEnd(): number {
    const ranges = this.buffer?.buffered;
    return ranges && ranges.length > 0 ? ranges.end(ranges.length - 1) : this.start;
  }

  private restart(time: number): void {
    if (!this.buffer) {
      this.pendingStart = time;
      return;
    }
    this.gen += 1;
    this.start = Math.max(0, time - this.options.lead);
    this.queue = [];
    this.queuedBytes = 0;
    this.ended = false;
    this.held = false;
    this.needsClear = true;
    this.needsOffset = true;
    this.options.post({ type: 'stream', track: this.options.kind, gen: this.gen, time: this.start });
    try {
      if (this.source.readyState === 'open') {
        this.buffer.abort();
      }
    } catch {
      // Nothing was being appended.
    }
    this.pump();
  }

  private hold(paused: boolean): void {
    if (this.held !== paused) {
      this.held = paused;
      this.options.post({ type: 'flow', track: this.options.kind, gen: this.gen, paused });
    }
  }

  private pump(): void {
    const buffer = this.buffer;
    if (!buffer || buffer.updating || this.failed) {
      return;
    }
    try {
      if (this.needsClear) {
        this.needsClear = false;
        if (buffer.buffered.length > 0) {
          buffer.remove(0, Infinity);
          return;
        }
      }
      if (this.needsOffset) {
        this.needsOffset = false;
        buffer.timestampOffset = this.start - this.options.delay;
      }

      const now = this.options.clock();
      const ranges = buffer.buffered;
      if (ranges.length > 0 && ranges.start(0) < now - 2 * KEEP_BEHIND) {
        this.start = Math.max(this.start, now - KEEP_BEHIND);
        buffer.remove(0, now - KEEP_BEHIND);
        return;
      }

      const ahead = this.bufferedEnd() - now;
      if (this.queue.length === 0) {
        if (this.ended && this.source.readyState === 'open') {
          this.source.endOfStream();
        } else if (ahead < this.options.low) {
          this.hold(false);
        }
        return;
      }
      if (ahead > this.options.high) {
        this.hold(true);
        return;
      }
      const chunk = this.queue.shift();
      if (chunk) {
        this.queuedBytes -= chunk.byteLength;
        try {
          buffer.appendBuffer(chunk as BufferSource);
        } catch (error) {
          if (error instanceof DOMException && error.name === 'QuotaExceededError') {
            // Full: put the piece back, drop what was already played and wait.
            this.queue.unshift(chunk);
            this.queuedBytes += chunk.byteLength;
            this.hold(true);
            const dropTo = Math.max(0, now - 5);
            if (buffer.buffered.length > 0 && buffer.buffered.start(0) < dropTo) {
              this.start = Math.max(this.start, dropTo);
              buffer.remove(0, dropTo);
            }
            return;
          }
          throw error;
        }
      }
      this.hold(this.queuedBytes > MAX_QUEUED_BYTES);
    } catch (error) {
      this.fail(this.gen, error instanceof Error ? error.message : String(error));
    }
  }
}
