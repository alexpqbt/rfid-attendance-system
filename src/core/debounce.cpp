#include "debounce.h"

#include <string.h>

Debouncer::Debouncer(uint32_t windowMs) : windowMs_(windowMs), lastMs_(0), hasLast_(false), last_{} {}

bool Debouncer::accept(const char* uidHex, uint32_t now) {
  if (uidHex == nullptr) return false;
  if (hasLast_ && strcmp(uidHex, last_) == 0 && static_cast<uint32_t>(now - lastMs_) < windowMs_) {
    return false;
  }
  strncpy(last_, uidHex, sizeof(last_) - 1);
  last_[sizeof(last_) - 1] = '\0';
  lastMs_ = now;
  hasLast_ = true;
  return true;
}
