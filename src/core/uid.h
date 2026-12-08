#pragma once

#include <stddef.h>
#include <stdint.h>

// MIFARE Classic 1K cards carry a 4-byte UID.
constexpr uint8_t kClassic1kUidLen = 4;
// 8 hex chars + NUL.
constexpr size_t kUidHexSize = kClassic1kUidLen * 2 + 1;

bool isClassic1kUid(uint8_t len);

// Writes the UID as 8 upper-case hex chars + NUL into `out` (at least kUidHexSize bytes).
// Returns false (and writes an empty string) if `len` is not a Classic 1K UID length.
bool uidToHex(const uint8_t* bytes, uint8_t len, char* out);
