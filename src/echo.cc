// SpeexDSP's acoustic echo canceller (MDF) followed by its residual echo suppressor (preprocess),
// synchronous: one frame in, one frame out, on the calling thread. A 20 ms frame takes far less
// than a millisecond, and the caller needs the frames in order and at once.
//
// The canceller learns the echo path from what was played (play) and what was recorded (rec), the
// two given together, frame by frame (speex_echo_cancellation). The filter length must cover the
// echo's delay plus its tail.

#include <napi.h>
#include <cstring>
#include "../deps/speex/speex_echo.h"
#include "../deps/speex/speex_preprocess.h"
#include "echo.hh"

// Built with NAPI_DISABLE_CPP_EXCEPTIONS: a C++ throw would end the process, not reach JavaScript.
static Napi::Value jsError(Napi::Env env, const char *message) {
  Napi::Error::New(env, message).ThrowAsJavaScriptException();
  return env.Undefined();
}

struct EchoCanceller {
  SpeexEchoState *echo;
  SpeexPreprocessState *pre;
  int frameSize;
};

static void finalizeEchoCanceller(Napi::Env env, EchoCanceller *ec) {
  if (ec->pre) speex_preprocess_state_destroy(ec->pre);
  if (ec->echo) speex_echo_state_destroy(ec->echo);
  delete ec;
}

// createEchoCanceller(frameSize, filterLength, sampleRate, suppressDb?, suppressActiveDb?)
static Napi::Value createEchoCanceller(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  if (info.Length() < 3 || !info[0].IsNumber() || !info[1].IsNumber() || !info[2].IsNumber()) {
    return jsError(env, "Should get frameSize, filterLength, sampleRate[, suppressDb, suppressActiveDb]");
  }
  int frameSize = info[0].As<Napi::Number>().Int32Value();
  int filterLength = info[1].As<Napi::Number>().Int32Value();
  int sampleRate = info[2].As<Napi::Number>().Int32Value();
  if (frameSize < 1 || filterLength < frameSize || sampleRate < 1) {
    return jsError(env, "frameSize >= 1, filterLength >= frameSize, sampleRate >= 1");
  }

  EchoCanceller *ec = new EchoCanceller();
  ec->frameSize = frameSize;
  ec->echo = speex_echo_state_init(frameSize, filterLength);
  ec->pre = speex_preprocess_state_init(frameSize, sampleRate);
  if (!ec->echo || !ec->pre) {
    finalizeEchoCanceller(env, ec);
    return jsError(env, "Error while initializing the speex echo canceller");
  }
  speex_echo_ctl(ec->echo, SPEEX_ECHO_SET_SAMPLING_RATE, &sampleRate);

  // Only the residual echo suppression: no denoise, no gain control, no dereverb. Its VAD is off by
  // default (setting it prints a warning).
  int off = 0;
  speex_preprocess_ctl(ec->pre, SPEEX_PREPROCESS_SET_DENOISE, &off);
  speex_preprocess_ctl(ec->pre, SPEEX_PREPROCESS_SET_AGC, &off);
  speex_preprocess_ctl(ec->pre, SPEEX_PREPROCESS_SET_DEREVERB, &off);
  speex_preprocess_ctl(ec->pre, SPEEX_PREPROCESS_SET_ECHO_STATE, ec->echo);
  if (info.Length() > 3 && info[3].IsNumber()) {
    int suppress = info[3].As<Napi::Number>().Int32Value(); // negative dB, default -40
    speex_preprocess_ctl(ec->pre, SPEEX_PREPROCESS_SET_ECHO_SUPPRESS, &suppress);
  }
  if (info.Length() > 4 && info[4].IsNumber()) {
    int suppressActive = info[4].As<Napi::Number>().Int32Value(); // while the near end talks, default -15
    speex_preprocess_ctl(ec->pre, SPEEX_PREPROCESS_SET_ECHO_SUPPRESS_ACTIVE, &suppressActive);
  }

  return Napi::External<EchoCanceller>::New(env, ec, finalizeEchoCanceller);
}

// echoCancel(state, rec, play): the recorded frame without the echo of the played one (new Buffer).
static Napi::Value echoCancel(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  if (info.Length() != 3 || !info[0].IsExternal() || !info[1].IsBuffer() || !info[2].IsBuffer()) {
    return jsError(env, "Should get echoCanceller, rec and play");
  }
  EchoCanceller *ec = info[0].As<Napi::External<EchoCanceller>>().Data();
  Napi::Buffer<uint8_t> rec = info[1].As<Napi::Buffer<uint8_t>>();
  Napi::Buffer<uint8_t> play = info[2].As<Napi::Buffer<uint8_t>>();
  size_t bytes = (size_t)ec->frameSize * 2;
  if (rec.Length() != bytes || play.Length() != bytes) {
    return jsError(env, "rec and play must be one frame each (frameSize 16-bit samples)");
  }

  // Copies: Node Buffers may be unaligned for int16_t.
  spx_int16_t *recFrame = new spx_int16_t[ec->frameSize];
  spx_int16_t *playFrame = new spx_int16_t[ec->frameSize];
  Napi::Buffer<uint8_t> out = Napi::Buffer<uint8_t>::New(env, bytes);
  spx_int16_t *outFrame = new spx_int16_t[ec->frameSize];
  memcpy(recFrame, rec.Data(), bytes);
  memcpy(playFrame, play.Data(), bytes);

  speex_echo_cancellation(ec->echo, recFrame, playFrame, outFrame);
  speex_preprocess_run(ec->pre, outFrame);

  memcpy(out.Data(), outFrame, bytes);
  delete[] recFrame;
  delete[] playFrame;
  delete[] outFrame;
  return out;
}

static Napi::Value echoReset(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  if (info.Length() != 1 || !info[0].IsExternal()) return jsError(env, "Should get echoCanceller");
  EchoCanceller *ec = info[0].As<Napi::External<EchoCanceller>>().Data();
  speex_echo_state_reset(ec->echo);
  return env.Undefined();
}

void InitEcho(Napi::Env env, Napi::Object exports) {
  exports.Set(Napi::String::New(env, "createEchoCanceller"), Napi::Function::New(env, createEchoCanceller));
  exports.Set(Napi::String::New(env, "echoCancel"), Napi::Function::New(env, echoCancel));
  exports.Set(Napi::String::New(env, "echoReset"), Napi::Function::New(env, echoReset));
}
