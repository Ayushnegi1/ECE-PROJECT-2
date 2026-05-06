# PlateWise IoT firmware (ESP32 + HX711)

A minimal, production-shaped firmware for an ESP32 with an HX711 load cell that
talks to PlateWise.

## Bill of materials

| Part                    | Qty | Notes                            |
| ----------------------- | --- | -------------------------------- |
| ESP32 dev board         | 1   | Any flavour with Wi-Fi           |
| HX711 24-bit ADC module | 1   | "Green PCB" version is fine      |
| Load cell (5 – 10 kg)   | 1   | Bar or button style              |
| Push button (tare)      | 1   | Connects GPIO 0 → GND            |
| 3D-printed plate cradle | 1   | Optional but nice                |

## Wiring

```
HX711   →   ESP32
  VCC   →   3V3
  GND   →   GND
  DT    →   GPIO 16
  SCK   →   GPIO 4

Load cell  →  HX711 (E+, E-, A+, A-)
Tare btn   →  GPIO 0 ↔ GND  (board's BOOT button works)
LED        →  GPIO 2 (built-in on most boards)
```

## Build & flash

1. Install Arduino IDE 2.x (or PlatformIO).
2. Boards Manager → install **esp32** by Espressif.
3. Library Manager → install:
   - **HX711** by Bogdan Necula (≥ 0.7.5)
   - **ArduinoJson** by Benoit Blanchon (≥ 6.21)
4. Open `esp32_sensor.ino`.
5. Edit the `USER CONFIGURATION` block at the top:
   - `WIFI_SSID`, `WIFI_PASSWORD`
   - `PLATEWISE_HOST` (your Vercel URL, no trailing slash)
   - `SENSOR_API_KEY` (must match the `SENSOR_API_KEY` env var on Vercel)
6. **Calibrate once:** set `CALIBRATION_MODE = true`, upload, open Serial Monitor @ 115200 baud, follow the prompts. Copy the printed `CALIBRATION_FACTOR` back into the sketch, set `CALIBRATION_MODE = false`, upload again.
7. Boot the device. Serial monitor should print its LAN IP, e.g. `192.168.1.42`.

## Local API the board exposes

```
GET  http://<esp32-ip>/health
POST http://<esp32-ip>/weigh
     body: { "session_id": "<uuid from PlateWise>" }
```

`POST /weigh` blocks for up to ~8 s while it waits for a stable plate weight,
then forwards it to PlateWise (`/api/waste/session/weigh`) with the
`x-sensor-key` header and finally returns the API's response so the kiosk knows
whether the record was accepted.

## End-to-end flow

```
Phone / kiosk
   │ 1. user logs in, scans QR
   │ 2. POST /api/waste/session/start  →  returns session_id
   │ 3. POST http://<esp32-ip>/weigh   { session_id }
   ▼
ESP32
   │ 4. reads stable weight from load cell
   │ 5. POST https://<your-app>.vercel.app/api/waste/session/weigh
   │    headers: x-sensor-key
   │    body:    { session_id, grams, sensor_id }
   ▼
PlateWise serverless API + Supabase
   │ 6. session marked weighed
   ▼
Phone / kiosk
   │ 7. POST /api/waste/session/confirm  →  record saved
```

## Production hardening checklist

- [ ] Replace `tls.setInsecure()` with a pinned root-CA bundle for your Vercel domain.
- [ ] Persist last calibration factor in NVS (`Preferences` library) so a re-flash doesn't lose it.
- [ ] Add an OLED display (SSD1306) showing live weight + status.
- [ ] Use mDNS so the kiosk can find the board as `platewise-scale-01.local` instead of by IP.
- [ ] Power the load cell from a dedicated 3.3 V LDO for cleaner readings.
