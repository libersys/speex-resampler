"use strict";
// SpeexDSP's echo canceller (MDF) plus its residual echo suppressor, for 16-bit little-endian mono
// PCM. Synchronous: one frame in, one frame out.
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpeexEchoCanceller = void 0;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const native = require("../build/Release/speex.node");
class SpeexEchoCanceller {
    constructor({ frameSize, filterLength, sampleRate, suppressDb, suppressActiveDb }) {
        this.frameSize = frameSize;
        this.frameBytes = frameSize * 2;
        this._state = native.createEchoCanceller(frameSize, filterLength, sampleRate, suppressDb, suppressActiveDb);
    }
    /**
     * The recorded frame without the echo of what was played. play is the frame played at the time
     * rec was recorded (silence when nothing was); the filter covers the echo's delay.
     */
    process(rec, play) {
        return native.echoCancel(this._state, rec, play);
    }
    /** Forgets the learned echo path (a new call on the same canceller). */
    reset() {
        native.echoReset(this._state);
    }
}
exports.SpeexEchoCanceller = SpeexEchoCanceller;
exports.default = SpeexEchoCanceller;
