#include "doctest.h"

#include "core/led_pattern.h"

namespace {
void checkPattern(TapResult r, uint8_t count, uint16_t on, uint16_t off) {
  const LedPattern p = patternFor(r);
  CHECK(p.count == count);
  CHECK(p.on_ms == on);
  CHECK(p.off_ms == off);
}
}  // namespace

TEST_CASE("led_pattern: every TapResult") {
  checkPattern(TapResult::In, 1, 1000, 0);         // 1 long
  checkPattern(TapResult::Out, 2, 200, 200);       // 2 short
  checkPattern(TapResult::NotEnrolled, 3, 400, 200);  // 3 medium
  checkPattern(TapResult::UnknownCard, 4, 100, 100);  // 4 fast
  checkPattern(TapResult::Ignored, 0, 0, 0);       // none
  checkPattern(TapResult::Error, 6, 50, 50);       // 6 rapid
}

TEST_CASE("led_pattern: durations distinguish kinds") {
  CHECK(patternFor(TapResult::In).on_ms > patternFor(TapResult::NotEnrolled).on_ms);
  CHECK(patternFor(TapResult::NotEnrolled).on_ms > patternFor(TapResult::Out).on_ms);
  CHECK(patternFor(TapResult::Out).on_ms > patternFor(TapResult::UnknownCard).on_ms);
  CHECK(patternFor(TapResult::UnknownCard).on_ms > patternFor(TapResult::Error).on_ms);
}
