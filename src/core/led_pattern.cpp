#include "led_pattern.h"

LedPattern patternFor(TapResult r) {
  switch (r) {
    case TapResult::In: return {1, 1000, 0};
    case TapResult::Out: return {2, 200, 200};
    case TapResult::NotEnrolled: return {3, 400, 200};
    case TapResult::UnknownCard: return {4, 100, 100};
    case TapResult::Ignored: return {0, 0, 0};
    case TapResult::Error: return {6, 50, 50};
  }
  return {6, 50, 50};
}
