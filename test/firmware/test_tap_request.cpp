#include "doctest.h"

#include <string.h>

#include "core/tap_request.h"

TEST_CASE("tap_request: body format") {
  char out[128];
  CHECK(buildTapBody("A1B2C3D4", "dev-device-key", out, sizeof(out)));
  CHECK(strcmp(out, R"({"p_uid":"A1B2C3D4","p_device_key":"dev-device-key"})") == 0);
}

TEST_CASE("tap_request: body escaping") {
  char out[128];
  CHECK(buildTapBody("A1B2C3D4", "k\"e\\y\n", out, sizeof(out)));
  CHECK(strcmp(out, R"({"p_uid":"A1B2C3D4","p_device_key":"k\"e\\y\n"})") == 0);
}

TEST_CASE("tap_request: body buffer too small") {
  char out[16];
  CHECK_FALSE(buildTapBody("A1B2C3D4", "dev-device-key", out, sizeof(out)));
  CHECK(out[0] == '\0');
}

TEST_CASE("tap_request: body exact fit") {
  const char expected[] = R"({"p_uid":"A","p_device_key":"B"})";
  char out[sizeof(expected)];
  CHECK(buildTapBody("A", "B", out, sizeof(out)));
  CHECK(strcmp(out, expected) == 0);
  char small[sizeof(expected) - 1];
  CHECK_FALSE(buildTapBody("A", "B", small, sizeof(small)));
}

TEST_CASE("tap_request: URL without trailing slash") {
  char out[128];
  CHECK(buildRpcUrl("http://192.168.1.10:54321", out, sizeof(out)));
  CHECK(strcmp(out, "http://192.168.1.10:54321/rest/v1/rpc/record_tap") == 0);
}

TEST_CASE("tap_request: URL with trailing slash") {
  char out[128];
  CHECK(buildRpcUrl("https://abc.supabase.co/", out, sizeof(out)));
  CHECK(strcmp(out, "https://abc.supabase.co/rest/v1/rpc/record_tap") == 0);
  CHECK(buildRpcUrl("https://abc.supabase.co//", out, sizeof(out)));
  CHECK(strcmp(out, "https://abc.supabase.co/rest/v1/rpc/record_tap") == 0);
}

TEST_CASE("tap_request: URL buffer too small") {
  char out[20];
  CHECK_FALSE(buildRpcUrl("https://abc.supabase.co", out, sizeof(out)));
  CHECK(out[0] == '\0');
}

TEST_CASE("tap_request: extractHost") {
  char out[64];
  CHECK(extractHost("https://abc.supabase.co", out, sizeof(out)));
  CHECK(strcmp(out, "abc.supabase.co") == 0);
  CHECK(extractHost("https://abc.supabase.co/", out, sizeof(out)));
  CHECK(strcmp(out, "abc.supabase.co") == 0);
  CHECK(extractHost("http://192.168.1.10:54321", out, sizeof(out)));
  CHECK(strcmp(out, "192.168.1.10") == 0);
  CHECK_FALSE(extractHost("abc.supabase.co", out, sizeof(out)));
  CHECK_FALSE(extractHost("https://", out, sizeof(out)));
  char small[4];
  CHECK_FALSE(extractHost("https://abc.supabase.co", small, sizeof(small)));
}
