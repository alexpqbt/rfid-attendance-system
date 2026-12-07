#include <Wire.h>
#include <Adafruit_PN532.h>

Adafruit_PN532 nfc(-1, -1, &Wire);

void setup() {
  Serial.begin(115200);
  Wire.begin(D2, D1);  // SDA, SCL
  nfc.begin();

  uint32_t ver = nfc.getFirmwareVersion();
  if (!ver) {
    Serial.println("PN532 not detected");
    return;
  }

  Serial.print("PN532 detected, firmware ");
  Serial.print((ver >> 16) & 0xFF);
  Serial.print('.');
  Serial.println((ver >> 8) & 0xFF);
}

void loop() {
}
