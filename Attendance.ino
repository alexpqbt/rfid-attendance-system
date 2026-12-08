#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <Wire.h>
#include <Adafruit_PN532.h>

// Outside the project: <Arduino user dir>/libraries/AttendanceSecrets/attendance_secrets.h
// (template: secrets.example.h). Resolved by the Arduino library search.
#include <attendance_secrets.h>
#include "src/core/debounce.h"
#include "src/core/led_pattern.h"
#include "src/core/tap_request.h"
#include "src/core/tap_response.h"
#include "src/core/uid.h"

constexpr uint32_t kWifiConnectTimeoutMs = 15000;
constexpr uint32_t kWifiRetryIntervalMs = 10000;
constexpr uint16_t kHttpTimeoutMs = 5000;
constexpr uint16_t kNfcReadTimeoutMs = 200;  // keeps loop() responsive for WiFi checks

Adafruit_PN532 nfc(-1, -1, &Wire);
Debouncer debouncer;
char rpcUrl[160];
bool nfcReady = false;
uint32_t lastWifiAttemptMs = 0;
#if USE_PRODUCTION
bool tlsMfln = false;  // server supports 512-byte TLS fragments
#endif

// LED_BUILTIN (GPIO2/D4) is active-low.
void ledOff() { digitalWrite(LED_BUILTIN, HIGH); }
void ledOn() { digitalWrite(LED_BUILTIN, LOW); }

void blink(const LedPattern& p) {
  for (uint8_t i = 0; i < p.count; i++) {
    ledOn();
    delay(p.on_ms);
    ledOff();
    delay(p.off_ms);
  }
}

void connectWifi() {
  Serial.print("WiFi: connecting to ");
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  lastWifiAttemptMs = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - lastWifiAttemptMs < kWifiConnectTimeoutMs) {
    delay(250);
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("WiFi: connected, IP ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("WiFi: not connected, will retry");
  }
}

void checkWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - lastWifiAttemptMs < kWifiRetryIntervalMs) return;
  Serial.println("WiFi: reconnecting");
  lastWifiAttemptMs = millis();
  WiFi.reconnect();
}

TapResult postTap(const char* uidHex) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("HTTP: no WiFi");
    return TapResult::Error;
  }

  char body[192];
  if (!buildTapBody(uidHex, DEVICE_KEY, body, sizeof(body))) {
    Serial.println("HTTP: body too long");
    return TapResult::Error;
  }

#if USE_PRODUCTION
  BearSSL::WiFiClientSecure client;
  client.setInsecure();  // no CA pinning (known limitation)
  if (tlsMfln) {
    client.setBufferSizes(512, 512);
  } else {
    client.setBufferSizes(16384, 512);  // server rejects MFLN: full-size receive buffer required
  }
#else
  WiFiClient client;
#endif

  HTTPClient http;
  http.setTimeout(kHttpTimeoutMs);
  if (!http.begin(client, rpcUrl)) {
    Serial.println("HTTP: begin failed");
    return TapResult::Error;
  }
  http.addHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
  http.addHeader("Content-Type", "application/json");

  const int code = http.POST(reinterpret_cast<uint8_t*>(body), strlen(body));
  String resp;
  if (code > 0) {
    resp = http.getString();
  } else {
    Serial.print("HTTP: ");
    Serial.println(http.errorToString(code));
  }
  http.end();

  Serial.print("HTTP ");
  Serial.print(code);
  Serial.print(": ");
  Serial.println(resp);
  return parseTapResponse(code, resp.c_str());
}

void setup() {
  Serial.begin(115200);
  Serial.println();
  pinMode(LED_BUILTIN, OUTPUT);
  ledOff();

  if (!buildRpcUrl(SUPABASE_URL, rpcUrl, sizeof(rpcUrl))) {
    Serial.println("Config: SUPABASE_URL too long");
  }
  Serial.print("RPC: ");
  Serial.println(rpcUrl);

  Wire.begin(D2, D1);  // SDA, SCL
  nfc.begin();

  uint32_t ver = nfc.getFirmwareVersion();
  if (!ver) {
    Serial.println("PN532 not detected");
  } else {
    Serial.print("PN532 detected, firmware ");
    Serial.print((ver >> 16) & 0xFF);
    Serial.print('.');
    Serial.println((ver >> 8) & 0xFF);
    nfc.SAMConfig();
    nfcReady = true;
  }

  connectWifi();

#if USE_PRODUCTION
  char host[96];
  if (WiFi.status() == WL_CONNECTED && extractHost(SUPABASE_URL, host, sizeof(host))) {
    BearSSL::WiFiClientSecure probe;
    tlsMfln = probe.probeMaxFragmentLength(host, 443, 512);
    Serial.print("TLS: MFLN 512 ");
    Serial.println(tlsMfln ? "supported" : "not supported");
  }
#endif
}

void loop() {
  checkWifi();

  if (!nfcReady) {
    blink(patternFor(TapResult::Error));
    delay(2000);
    return;
  }

  uint8_t uid[7];
  uint8_t uidLength = 0;
  if (!nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &uidLength, kNfcReadTimeoutMs)) return;

  char uidHex[kUidHexSize];
  if (!uidToHex(uid, uidLength, uidHex)) {
    Serial.print("Card: unsupported UID length ");
    Serial.println(uidLength);
    return;
  }
  if (!debouncer.accept(uidHex, millis())) return;

  Serial.print("Card: ");
  Serial.println(uidHex);

  const TapResult result = postTap(uidHex);
  Serial.print("Result: ");
  Serial.println(tapResultName(result));
  blink(patternFor(result));
}
