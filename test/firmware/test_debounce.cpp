#include "doctest.h"

#include "core/debounce.h"

TEST_CASE("debounce: first tap accepted") {
  Debouncer d;
  CHECK(d.accept("A1B2C3D4", 0));
}

TEST_CASE("debounce: same UID within 3 s ignored") {
  Debouncer d;
  CHECK(d.accept("A1B2C3D4", 1000));
  CHECK_FALSE(d.accept("A1B2C3D4", 1001));
  CHECK_FALSE(d.accept("A1B2C3D4", 3999));
}

TEST_CASE("debounce: different UID accepted") {
  Debouncer d;
  CHECK(d.accept("A1B2C3D4", 1000));
  CHECK(d.accept("11223344", 1100));
  // Previous UID is no longer the last one.
  CHECK(d.accept("A1B2C3D4", 1200));
}

TEST_CASE("debounce: same UID at or after 3 s accepted") {
  Debouncer d;
  CHECK(d.accept("A1B2C3D4", 1000));
  CHECK(d.accept("A1B2C3D4", 4000));
  CHECK_FALSE(d.accept("A1B2C3D4", 6999));
  CHECK(d.accept("A1B2C3D4", 10000));
}

TEST_CASE("debounce: millis() wraparound") {
  Debouncer d;
  const uint32_t nearMax = 0xFFFFFFFFu - 999u;  // 1000 ms before wrap
  CHECK(d.accept("A1B2C3D4", nearMax));
  CHECK_FALSE(d.accept("A1B2C3D4", 1000u));  // 2001 ms elapsed across wrap
  CHECK(d.accept("A1B2C3D4", 2000u));        // 3001 ms elapsed across wrap
}

TEST_CASE("debounce: null UID rejected") {
  Debouncer d;
  CHECK_FALSE(d.accept(nullptr, 0));
}
