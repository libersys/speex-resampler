"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const perf_hooks_1 = require("perf_hooks");
const index_1 = require("./index");
// A synthetic echo path: what we play comes back DELAY_MS later, ECHO_GAIN quieter and smeared
// (a few taps). Measures the echo removed (ERLE) once converged, a near-end voice kept through
// double talk, and the cost per frame.
const assert = (condition, message) => {
    if (!condition)
        throw new Error(message);
};
const RATE = 24000;
const FRAME = 480; // 20 ms
const DELAY_MS = 150;
const ECHO_GAIN = 0.32; // -10 dB
const TAIL_MS = 400;
// Deterministic noise, shaped like speech: band-limited and syllable-modulated.
const voice = (seed, seconds, level) => {
    let s = seed;
    const rand = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
    const n = seconds * RATE;
    const out = new Float64Array(n);
    let lp = 0;
    for (let i = 0; i < n; i++) {
        lp = 0.85 * lp + 0.15 * rand(); // low-pass
        const syllable = 0.5 + 0.5 * Math.sin((2 * Math.PI * 4 * i) / RATE + seed); // ~4 Hz
        out[i] = lp * syllable * level;
    }
    return out;
};
const echoOf = (far) => {
    const d = Math.round((DELAY_MS * RATE) / 1000);
    const taps = [1, 0.5, -0.3, 0.2, 0.1];
    const out = new Float64Array(far.length);
    for (let i = 0; i < far.length; i++) {
        let v = 0;
        for (let k = 0; k < taps.length; k++) {
            const j = i - d - k * 7;
            if (j >= 0)
                v += taps[k] * far[j];
        }
        out[i] = v * ECHO_GAIN;
    }
    return out;
};
const toFrame = (x, start) => {
    const b = Buffer.alloc(FRAME * 2);
    for (let i = 0; i < FRAME; i++)
        b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[start + i] ?? 0))), i * 2);
    return b;
};
const energy = (b) => {
    let e = 0;
    for (let i = 0; i < FRAME; i++)
        e += b.readInt16LE(i * 2) ** 2;
    return e;
};
const SECONDS = 12;
const DOUBLE_TALK_FROM = 9; // seconds
const far = voice(1, SECONDS, 9000);
const near = voice(7, SECONDS, 6000);
const echo = echoOf(far);
const rec = new Float64Array(far.length);
for (let i = 0; i < rec.length; i++)
    rec[i] = echo[i] + (i >= DOUBLE_TALK_FROM * RATE ? near[i] : 0);
const aec = new index_1.SpeexEchoCanceller({ frameSize: FRAME, filterLength: (TAIL_MS * RATE) / 1000, sampleRate: RATE });
let echoIn = 0;
let echoOut = 0;
let nearIn = 0;
let dtOut = 0;
let spent = 0;
const frames = Math.floor(far.length / FRAME);
for (let f = 0; f < frames; f++) {
    const start = f * FRAME;
    const t0 = perf_hooks_1.performance.now();
    const out = aec.process(toFrame(rec, start), toFrame(far, start));
    spent += perf_hooks_1.performance.now() - t0;
    const sec = start / RATE;
    if (sec >= 5 && sec < DOUBLE_TALK_FROM) {
        echoIn += energy(toFrame(rec, start));
        echoOut += energy(out);
    }
    else if (sec >= DOUBLE_TALK_FROM + 0.5) {
        nearIn += energy(toFrame(near, start));
        dtOut += energy(out);
    }
}
const erle = 10 * Math.log10(echoIn / Math.max(echoOut, 1));
const nearKept = 10 * Math.log10(dtOut / nearIn);
const perFrameMs = spent / frames;
console.log(`echo removed (ERLE): ${erle.toFixed(1)} dB`);
console.log(`near-end voice in double talk: ${nearKept.toFixed(1)} dB vs alone`);
console.log(`cost: ${perFrameMs.toFixed(3)} ms per 20 ms frame (${TAIL_MS} ms filter at ${RATE} Hz)`);
assert(erle > 20, `echo removed ${erle.toFixed(1)} dB, expected > 20`);
assert(nearKept > -6 && nearKept < 3, `near-end voice ${nearKept.toFixed(1)} dB, expected within -6..3 dB`);
// Wrong sizes are a JavaScript error, not a crash.
let threw = false;
try {
    aec.process(Buffer.alloc(10), Buffer.alloc(10));
}
catch {
    threw = true;
}
assert(threw, "a wrong frame size must throw");
console.log("echo canceller tests passed");
