#pragma once

enum class TapResult { In, Out, NotEnrolled, UnknownCard, Ignored, Error };

// Maps the record_tap RPC response to a TapResult.
// Anything other than HTTP 200 with a recognised status is Error.
TapResult parseTapResponse(int httpCode, const char* body);

const char* tapResultName(TapResult r);
