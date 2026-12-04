#ifndef NODE_SPEEX_ECHO_H
#define NODE_SPEEX_ECHO_H

#include <napi.h>

// Adds createEchoCanceller, echoCancel and echoReset to the module's exports.
void InitEcho(Napi::Env env, Napi::Object exports);

#endif
