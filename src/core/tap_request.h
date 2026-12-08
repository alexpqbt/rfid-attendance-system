#pragma once

#include <stddef.h>

// Appends "/rest/v1/rpc/record_tap" to `base`, dropping any trailing slashes of `base`.
// Returns false if `out` is too small.
bool buildRpcUrl(const char* base, char* out, size_t outSize);

// Writes {"p_uid":"<uid>","p_device_key":"<deviceKey>"} with JSON escaping.
// Returns false if `out` is too small.
bool buildTapBody(const char* uid, const char* deviceKey, char* out, size_t outSize);

// Extracts the host from "scheme://host[:port][/path]". Returns false if malformed or `out` is too small.
bool extractHost(const char* url, char* out, size_t outSize);
