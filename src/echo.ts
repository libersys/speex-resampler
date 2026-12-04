// SpeexDSP's echo canceller (MDF) plus its residual echo suppressor, for 16-bit little-endian mono
// PCM. Synchronous: one frame in, one frame out.

// eslint-disable-next-line @typescript-eslint/no-var-requires
const native: {
  createEchoCanceller: (
    frameSize: number,
    filterLength: number,
    sampleRate: number,
    suppressDb?: number,
    suppressActiveDb?: number
  ) => unknown;
  echoCancel: (state: unknown, rec: Buffer, play: Buffer) => Buffer;
  echoReset: (state: unknown) => void;
} = require("../build/Release/speex.node");

export interface SpeexEchoCancellerOptions {
  /** Samples per frame (20 ms at 24 kHz: 480). Every rec and play frame has exactly this many. */
  frameSize: number;
  /**
   * Samples the adaptive filter spans: the echo's delay plus its tail (speex suggests 100-500 ms).
   * Longer converges more slowly and costs more.
   */
  filterLength: number;
  sampleRate: number;
  /** Residual echo attenuation, negative dB (speex default -40). */
  suppressDb?: number;
  /** The same while the near end also talks (speex default -15). */
  suppressActiveDb?: number;
}

export class SpeexEchoCanceller {
  readonly frameSize: number;
  readonly frameBytes: number;
  private readonly _state: unknown;

  constructor({ frameSize, filterLength, sampleRate, suppressDb, suppressActiveDb }: SpeexEchoCancellerOptions) {
    this.frameSize = frameSize;
    this.frameBytes = frameSize * 2;
    this._state = native.createEchoCanceller(frameSize, filterLength, sampleRate, suppressDb, suppressActiveDb);
  }

  /**
   * The recorded frame without the echo of what was played. play is the frame played at the time
   * rec was recorded (silence when nothing was); the filter covers the echo's delay.
   */
  process(rec: Buffer, play: Buffer): Buffer {
    return native.echoCancel(this._state, rec, play);
  }

  /** Forgets the learned echo path (a new call on the same canceller). */
  reset(): void {
    native.echoReset(this._state);
  }
}

export default SpeexEchoCanceller;
