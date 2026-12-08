#include "doctest.h"

#include <string.h>

#include "core/tap_response.h"

TEST_CASE("tap_response: ok/in") {
  CHECK(parseTapResponse(200, R"({"status":"ok","direction":"in","name":"Ana","section":"CS101-A"})") ==
        TapResult::In);
}

TEST_CASE("tap_response: ok/out") {
  CHECK(parseTapResponse(200, R"({"status":"ok","direction":"out","name":"Ana","section":"CS101-A"})") ==
        TapResult::Out);
}

TEST_CASE("tap_response: ok with missing or unknown direction") {
  CHECK(parseTapResponse(200, R"({"status":"ok"})") == TapResult::Error);
  CHECK(parseTapResponse(200, R"({"status":"ok","direction":"sideways"})") == TapResult::Error);
}

TEST_CASE("tap_response: not_enrolled") {
  CHECK(parseTapResponse(200, R"({"status":"not_enrolled","name":"Ben","section":"CS101-A"})") ==
        TapResult::NotEnrolled);
}

TEST_CASE("tap_response: unknown_card") {
  CHECK(parseTapResponse(200, R"({"status":"unknown_card","uid":"DEADBEEF","section":"CS101-A"})") ==
        TapResult::UnknownCard);
}

TEST_CASE("tap_response: ignored") {
  CHECK(parseTapResponse(200, R"({"status":"ignored","name":"Ana","section":"CS101-A"})") ==
        TapResult::Ignored);
}

TEST_CASE("tap_response: PostgREST error body") {
  const char* err = R"({"code":"28000","details":null,"hint":null,"message":"invalid device key"})";
  CHECK(parseTapResponse(400, err) == TapResult::Error);
  CHECK(parseTapResponse(200, err) == TapResult::Error);
}

TEST_CASE("tap_response: malformed JSON") {
  CHECK(parseTapResponse(200, R"({"status":"ok","direction":)") == TapResult::Error);
  CHECK(parseTapResponse(200, "not json") == TapResult::Error);
  CHECK(parseTapResponse(200, R"(["ok"])") == TapResult::Error);
  CHECK(parseTapResponse(200, R"({"status":1})") == TapResult::Error);
}

TEST_CASE("tap_response: empty body") {
  CHECK(parseTapResponse(200, "") == TapResult::Error);
  CHECK(parseTapResponse(200, nullptr) == TapResult::Error);
}

TEST_CASE("tap_response: non-200") {
  const char* ok = R"({"status":"ok","direction":"in"})";
  CHECK(parseTapResponse(201, ok) == TapResult::Error);
  CHECK(parseTapResponse(401, ok) == TapResult::Error);
  CHECK(parseTapResponse(500, ok) == TapResult::Error);
  CHECK(parseTapResponse(-1, "") == TapResult::Error);  // HTTPClient connection failure
}

TEST_CASE("tap_response: names") {
  CHECK(strcmp(tapResultName(TapResult::In), "IN") == 0);
  CHECK(strcmp(tapResultName(TapResult::Out), "OUT") == 0);
  CHECK(strcmp(tapResultName(TapResult::NotEnrolled), "NOT_ENROLLED") == 0);
  CHECK(strcmp(tapResultName(TapResult::UnknownCard), "UNKNOWN_CARD") == 0);
  CHECK(strcmp(tapResultName(TapResult::Ignored), "IGNORED") == 0);
  CHECK(strcmp(tapResultName(TapResult::Error), "ERROR") == 0);
}
