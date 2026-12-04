{
  "targets": [
    {
      "target_name": "speex",
      "sources": [
        "src/resampler.cc",
        "src/echo.cc",
        "deps/speex/resample.c",
        "deps/speex/mdf.c",
        "deps/speex/preprocess.c",
        "deps/speex/fftwrap.c",
        "deps/speex/smallft.c",
        "deps/speex/filterbank.c"
      ],
      "include_dirs": [
        "<!@(node -p \"require('node-addon-api').include\")",
        "<(module_root_dir)/deps/speex"
      ],
      "dependencies": [
        "<!(node -p \"require('node-addon-api').gyp\")"
      ],
      "defines": [
        "NAPI_DISABLE_CPP_EXCEPTIONS",
        "FLOATING_POINT",
        "USE_SMALLFT",
        "EXPORT="
    ],
      "cflags_cc!": [ "-fno-exceptions" ]
    }
  ]
}
