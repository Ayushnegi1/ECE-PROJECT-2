/* ============================================================
   PlateWise — ESP32 + HX711 IoT plate-weight sensor
   ============================================================
   Hardware:
     - ESP32 dev board
     - HX711 24-bit ADC + load cell (any 5–10 kg cell works)
     - Optional: tare push-button on GPIO 0
     - Optional: status LED on GPIO 2 (most boards have one built-in)

   Wiring (HX711 → ESP32):
     VCC  → 3V3
     GND  → GND
     DT   → GPIO 16
     SCK  → GPIO 4

   Behaviour:
     1. Connects to Wi-Fi.
     2. Hosts a tiny HTTP server on the LAN:
            POST http://<esp32-ip>/weigh   { "session_id": "<uuid>" }
        A kiosk / phone calls this right after the QR scan.
     3. Reads a stable weight from the load cell.
     4. POSTs it (over HTTPS) to PlateWise:
            POST https://<your-app>.vercel.app/api/waste/session/weigh
            Header: x-sensor-key: <SENSOR_API_KEY>
            Body:   { "session_id": "<uuid>", "grams": 78.4, "sensor_id": "kitchen-scale-01" }
     5. Returns the API response to the local caller.
     6. Tare button on GPIO 0 zeroes the scale.

   Libraries (install via Arduino Library Manager):
     - "HX711"               by Bogdan Necula     (>= 0.7.5)
     - "ArduinoJson"         by Benoit Blanchon   (>= 6.21)
     - "WebServer" + "WiFi" + "HTTPClient" + "WiFiClientSecure"  (bundled with ESP32 core)

   First-time calibration:
     Set CALIBRATION_MODE = true once, upload, open Serial Monitor at 115200,
     follow the prompts, copy the printed factor into CALIBRATION_FACTOR,
     set CALIBRATION_MODE = false, re-upload.

   ============================================================ */

#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include "HX711.h"

// ---------- USER CONFIGURATION ----------
const char* WIFI_SSID       = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD   = "YOUR_WIFI_PASSWORD";
const char* PLATEWISE_HOST  = "https://YOUR-APP.vercel.app";   // no trailing slash
const char* SENSOR_API_KEY  = "your-sensor-api-key";           // matches Vercel env var
const char* SENSOR_ID       = "kitchen-scale-01";

const int   HX711_DT_PIN    = 16;
const int   HX711_SCK_PIN   = 4;
const int   TARE_BUTTON_PIN = 0;
const int   STATUS_LED_PIN  = 2;

const bool  CALIBRATION_MODE   = false;
const float CALIBRATION_FACTOR = 420.0f;   // <- replace after running calibration

const int   STABLE_READINGS    = 5;        // averaged samples
const int   STABLE_TOLERANCE_G = 2;        // grams jitter accepted as "stable"
const int   STABLE_TIMEOUT_MS  = 8000;     // give up after this many ms
// ----------------------------------------

HX711 scale;
WebServer server(80);

// -------- helpers --------
void blink(int times = 1, int ms = 80) {
  for (int i = 0; i < times; i++) {
    digitalWrite(STATUS_LED_PIN, HIGH); delay(ms);
    digitalWrite(STATUS_LED_PIN, LOW);  delay(ms);
  }
}

float readGramsAveraged(uint8_t samples = 10) {
  // HX711 returns the calibrated unit (we set scale to grams below).
  return scale.get_units(samples);
}

bool waitForStableWeight(float& grams_out) {
  unsigned long start = millis();
  float last = readGramsAveraged(STABLE_READINGS);
  while (millis() - start < (unsigned long)STABLE_TIMEOUT_MS) {
    delay(150);
    float now = readGramsAveraged(STABLE_READINGS);
    if (fabs(now - last) <= STABLE_TOLERANCE_G && now > 1.0) {
      grams_out = now;
      return true;
    }
    last = now;
  }
  grams_out = last;
  return last > 1.0;   // anything < 1g is treated as no plate
}

// -------- POST to PlateWise --------
struct PlateWiseResult { int http_code; String body; };

PlateWiseResult postToPlatewise(const String& session_id, float grams) {
  PlateWiseResult r{0, ""};
  WiFiClientSecure tls;
  tls.setInsecure();   // TODO for production: pin Vercel's CA fingerprint
  HTTPClient http;
  String url = String(PLATEWISE_HOST) + "/api/waste/session/weigh";
  if (!http.begin(tls, url)) return r;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-sensor-key", SENSOR_API_KEY);

  StaticJsonDocument<256> doc;
  doc["session_id"] = session_id;
  doc["grams"]      = grams;
  doc["sensor_id"]  = SENSOR_ID;
  String payload; serializeJson(doc, payload);

  r.http_code = http.POST(payload);
  r.body      = http.getString();
  http.end();
  return r;
}

// -------- HTTP handler: POST /weigh --------
void handleWeigh() {
  if (server.method() != HTTP_POST) {
    server.send(405, "application/json", "{\"error\":\"POST required\"}");
    return;
  }
  StaticJsonDocument<256> req;
  DeserializationError err = deserializeJson(req, server.arg("plain"));
  if (err) {
    server.send(400, "application/json", "{\"error\":\"invalid json\"}");
    return;
  }
  const char* session_id = req["session_id"] | "";
  if (!session_id || !*session_id) {
    server.send(400, "application/json", "{\"error\":\"session_id required\"}");
    return;
  }

  blink(2);
  Serial.printf("[platewise] weighing for session %s\n", session_id);
  float grams = 0;
  bool ok = waitForStableWeight(grams);
  if (!ok || grams < 1.0) {
    server.send(409, "application/json", "{\"error\":\"no plate detected\"}");
    return;
  }
  Serial.printf("[platewise] stable weight: %.2f g\n", grams);

  PlateWiseResult r = postToPlatewise(String(session_id), grams);
  Serial.printf("[platewise] api -> %d : %s\n", r.http_code, r.body.c_str());

  StaticJsonDocument<384> out;
  out["grams"]    = grams;
  out["api_code"] = r.http_code;
  out["api_body"] = r.body;
  String body; serializeJson(out, body);
  server.send(r.http_code >= 200 && r.http_code < 300 ? 200 : 502,
              "application/json", body);
}

void handleHealth() {
  StaticJsonDocument<128> doc;
  doc["ok"] = true;
  doc["sensor_id"] = SENSOR_ID;
  doc["ip"] = WiFi.localIP().toString();
  String s; serializeJson(doc, s);
  server.send(200, "application/json", s);
}

// -------- calibration --------
void runCalibration() {
  Serial.println(F("\n=== Calibration mode ==="));
  Serial.println(F("Remove all weight from the scale, then send any character."));
  while (!Serial.available()) delay(100);
  while (Serial.available()) Serial.read();
  scale.set_scale();
  scale.tare();
  Serial.println(F("Tared. Now place a KNOWN weight (e.g. 500 g) and send any character."));
  while (!Serial.available()) delay(100);
  while (Serial.available()) Serial.read();
  Serial.println(F("Enter the known weight in grams: "));
  while (!Serial.available()) delay(100);
  float known = Serial.parseFloat();
  long raw = scale.get_value(20);
  float factor = raw / known;
  Serial.printf("\nRaw=%ld  KnownGrams=%.2f\n", raw, known);
  Serial.printf("Set CALIBRATION_FACTOR = %.4f\n", factor);
  Serial.println(F("Set CALIBRATION_MODE = false and re-upload.\n"));
  while (true) delay(1000);
}

// -------- setup / loop --------
void setup() {
  Serial.begin(115200);
  pinMode(STATUS_LED_PIN, OUTPUT);
  pinMode(TARE_BUTTON_PIN, INPUT_PULLUP);

  scale.begin(HX711_DT_PIN, HX711_SCK_PIN);
  delay(500);
  if (CALIBRATION_MODE) runCalibration();

  scale.set_scale(CALIBRATION_FACTOR);
  scale.tare();
  Serial.println(F("[platewise] scale ready"));

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.printf("[platewise] connecting to %s", WIFI_SSID);
  while (WiFi.status() != WL_CONNECTED) { delay(400); Serial.print('.'); }
  Serial.printf("\n[platewise] online @ %s\n", WiFi.localIP().toString().c_str());
  blink(3);

  server.on("/weigh", HTTP_POST, handleWeigh);
  server.on("/health", HTTP_GET, handleHealth);
  server.begin();
  Serial.println(F("[platewise] HTTP server up on :80"));
}

void loop() {
  server.handleClient();
  if (digitalRead(TARE_BUTTON_PIN) == LOW) {
    Serial.println(F("[platewise] tare"));
    scale.tare();
    blink(1, 200);
    delay(400);
  }
}
