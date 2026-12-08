#include "tap_request.h"

#include <ArduinoJson.h>
#include <string.h>

namespace {
const char kRpcPath[] = "/rest/v1/rpc/record_tap";
}

bool buildRpcUrl(const char* base, char* out, size_t outSize) {
  if (base == nullptr || out == nullptr || outSize == 0) return false;
  out[0] = '\0';
  size_t baseLen = strlen(base);
  while (baseLen > 0 && base[baseLen - 1] == '/') baseLen--;
  const size_t total = baseLen + sizeof(kRpcPath) - 1;
  if (total + 1 > outSize) return false;
  memcpy(out, base, baseLen);
  memcpy(out + baseLen, kRpcPath, sizeof(kRpcPath));
  return true;
}

bool buildTapBody(const char* uid, const char* deviceKey, char* out, size_t outSize) {
  if (uid == nullptr || deviceKey == nullptr || out == nullptr || outSize == 0) return false;
  out[0] = '\0';
  JsonDocument doc;
  doc["p_uid"] = uid;
  doc["p_device_key"] = deviceKey;
  if (measureJson(doc) + 1 > outSize) return false;
  serializeJson(doc, out, outSize);
  return true;
}

bool extractHost(const char* url, char* out, size_t outSize) {
  if (url == nullptr || out == nullptr || outSize == 0) return false;
  out[0] = '\0';
  const char* sep = strstr(url, "://");
  if (sep == nullptr) return false;
  const char* start = sep + 3;
  const char* end = start;
  while (*end != '\0' && *end != ':' && *end != '/' && *end != '?') end++;
  const size_t len = static_cast<size_t>(end - start);
  if (len == 0 || len + 1 > outSize) return false;
  memcpy(out, start, len);
  out[len] = '\0';
  return true;
}
