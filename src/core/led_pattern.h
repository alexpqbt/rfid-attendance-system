#pragma once

#include <stdint.h>

#include "tap_response.h"

struct LedPattern {
  uint8_t count;
  uint16_t on_ms;
  uint16_t off_ms;
};

// In: 1 long. Out: 2 short. NotEnrolled: 3 medium. UnknownCard: 4 fast. Ignored: none. Error: 6 rapid.
LedPattern patternFor(TapResult r);
