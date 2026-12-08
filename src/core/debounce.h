#pragma once

#include <stdint.h>

#include "uid.h"

constexpr uint32_t kDebounceWindowMs = 3000;

// Rejects a repeat of the last accepted UID within the window.
// `now` is a millis() value; elapsed time uses unsigned subtraction, so millis() wraparound is safe.
class Debouncer {
 public:
  explicit Debouncer(uint32_t windowMs = kDebounceWindowMs);

  // Returns true if the tap should be processed; records it as the last accepted tap.
  bool accept(const char* uidHex, uint32_t now);

 private:
  uint32_t windowMs_;
  uint32_t lastMs_;
  bool hasLast_;
  char last_[kUidHexSize];
};
