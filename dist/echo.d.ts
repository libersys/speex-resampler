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
export declare class SpeexEchoCanceller {
    readonly frameSize: number;
    readonly frameBytes: number;
    private readonly _state;
    constructor({ frameSize, filterLength, sampleRate, suppressDb, suppressActiveDb }: SpeexEchoCancellerOptions);
    /**
     * The recorded frame without the echo of what was played. play is the frame played at the time
     * rec was recorded (silence when nothing was); the filter covers the echo's delay.
     */
    process(rec: Buffer, play: Buffer): Buffer;
    /** Forgets the learned echo path (a new call on the same canceller). */
    reset(): void;
}
export default SpeexEchoCanceller;
