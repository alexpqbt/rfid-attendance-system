#include "uid.h"

bool isClassic1kUid(uint8_t len) {
  return len == kClassic1kUidLen;
}

bool uidToHex(const uint8_t* bytes, uint8_t len, char* out) {
  static const char kHex[] = "0123456789ABCDEF";
  out[0] = '\0';
  if (bytes == nullptr || !isClassic1kUid(len)) return false;
  for (uint8_t i = 0; i < len; i++) {
    out[i * 2] = kHex[bytes[i] >> 4];
    out[i * 2 + 1] = kHex[bytes[i] & 0x0F];
  }
  out[len * 2] = '\0';
  return true;
}
