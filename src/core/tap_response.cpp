#include "tap_response.h"

#include <ArduinoJson.h>
#include <string.h>

TapResult parseTapResponse(int httpCode, const char* body) {
  if (httpCode != 200 || body == nullptr || body[0] == '\0') return TapResult::Error;

  JsonDocument doc;
  if (deserializeJson(doc, body) != DeserializationError::Ok) return TapResult::Error;
  if (!doc.is<JsonObject>()) return TapResult::Error;

  const char* status = doc["status"];
  if (status == nullptr) return TapResult::Error;

  if (strcmp(status, "ok") == 0) {
    const char* direction = doc["direction"];
    if (direction == nullptr) return TapResult::Error;
    if (strcmp(direction, "in") == 0) return TapResult::In;
    if (strcmp(direction, "out") == 0) return TapResult::Out;
    return TapResult::Error;
  }
  if (strcmp(status, "not_enrolled") == 0) return TapResult::NotEnrolled;
  if (strcmp(status, "unknown_card") == 0) return TapResult::UnknownCard;
  if (strcmp(status, "ignored") == 0) return TapResult::Ignored;
  return TapResult::Error;
}

const char* tapResultName(TapResult r) {
  switch (r) {
    case TapResult::In: return "IN";
    case TapResult::Out: return "OUT";
    case TapResult::NotEnrolled: return "NOT_ENROLLED";
    case TapResult::UnknownCard: return "UNKNOWN_CARD";
    case TapResult::Ignored: return "IGNORED";
    case TapResult::Error: return "ERROR";
  }
  return "ERROR";
}
