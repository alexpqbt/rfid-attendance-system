#include "doctest.h"

#include <string.h>

#include "core/uid.h"

TEST_CASE("uid: 4-byte UID formats as 8 upper-case hex chars") {
  const uint8_t uid[] = {0xA1, 0xB2, 0xC3, 0xD4};
  char out[kUidHexSize];
  CHECK(uidToHex(uid, 4, out));
  CHECK(strcmp(out, "A1B2C3D4") == 0);
}

TEST_CASE("uid: leading zeros kept") {
  const uint8_t uid[] = {0x0A, 0x00, 0x01, 0xF0};
  char out[kUidHexSize];
  CHECK(uidToHex(uid, 4, out));
  CHECK(strcmp(out, "0A0001F0") == 0);
}

TEST_CASE("uid: 7-byte UID rejected") {
  CHECK(isClassic1kUid(4));
  CHECK_FALSE(isClassic1kUid(7));
  CHECK_FALSE(isClassic1kUid(0));

  const uint8_t uid[] = {1, 2, 3, 4, 5, 6, 7};
  char out[kUidHexSize];
  memset(out, 'X', sizeof(out));
  CHECK_FALSE(uidToHex(uid, 7, out));
  CHECK(out[0] == '\0');
}

TEST_CASE("uid: null bytes rejected") {
  char out[kUidHexSize];
  CHECK_FALSE(uidToHex(nullptr, 4, out));
  CHECK(out[0] == '\0');
}
