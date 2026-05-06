# PlateWise

A complete food-waste management web app for hostels & messes.
**Frontend** (single HTML file) + **Vercel serverless API** + **Supabase Postgres**
+ optional **ESP32 + HX711** IoT sensor firmware.

## Features

1. **Login** — students & admins, JWT-based.
2. **Weekly waste graph** — per-student daily waste for the past 7 days.
3. **QR + sensor flow** — scan QR on the device, IoT scale POSTs the weight, student confirms.
4. **Meetings page** — students see warden meetings (date, time, topic, location).
5. **Admin dashboard** — campus-wide stats, top wasters, risk classification.
6. **Admin meeting scheduler** — create/cancel meetings with any student.
7. 📧 **Email notifications** when a meeting is scheduled (Resend; no-op if not configured).
8. 📱 **SMS notifications** (Twilio; no-op if not configured).
9. ⬇ **CSV export** of waste records from the admin dashboard, with date-range filter.
10. 🪧 **Public weekly leaderboard** at `/leaderboard.html` + a "Print noticeboard QR" button that produces a printable A5 poster with a QR pointing to it.
11. 🔌 **ESP32 firmware** (`firmware/esp32_sensor.ino`) for a real load-cell scale.

Mobile-first responsive UI works on phone, tablet and desktop.

## Project layout (Vercel-ready, flat root)

```
/
├── api/                    # Vercel serverless functions
│   ├── _supabase.js        # Shared admin client
│   ├── _helpers.js         # CORS, JWT, sensor key
│   ├── _notify.js          # Resend email + Twilio SMS (optional)
│   ├── health.js
│   ├── leaderboard.js      # Public, no-auth
│   ├── auth/{login,me,change-password}.js
│   ├── waste/session/{start,weigh,confirm}.js
│   ├── waste/my/{week,stats,history}.js
│   ├── waste/admin/{overview,students,export}.js
│   ├── meetings/{index,my,[id]}.js
│   └── users/{index,resolve-qr/[token],[id]/toggle}.js
├── frontend/public/
│   ├── index.html          # Main app
│   └── leaderboard.html    # Public noticeboard view
├── firmware/
│   ├── esp32_sensor.ino    # ESP32 + HX711 sketch
│   └── README.md           # Wiring + flashing guide
├── supabase/schema.sql     # Run once in Supabase SQL editor
├── vercel.json             # API + SPA + leaderboard routing
├── package.json
└── .env.example
```

## Demo accounts

After running `supabase/schema.sql`:

| Role    | Username  | Password   |
| ------- | --------- | ---------- |
| Student | `student` | `pass123`  |
| Admin   | `admin`   | `admin123` |

Six extra students are seeded with the same `pass123` so the admin dashboard isn't empty.

## API reference (auth via `Authorization: Bearer <jwt>`)

| Method | Path                                | Auth     | Description                         |
| ------ | ----------------------------------- | -------- | ----------------------------------- |
| GET    | `/api/health`                       | public   | Health probe                        |
| GET    | `/api/leaderboard`                  | public   | Weekly greenest students + savers   |
| POST   | `/api/auth/login`                   | public   | `{ username, password }` → JWT      |
| GET    | `/api/auth/me`                      | user     | Current user                        |
| POST   | `/api/auth/change-password`         | user     | `{ current_password, new_password }`|
| POST   | `/api/waste/session/start`          | user     | `{ qr_token, meal_type? }`          |
| POST   | `/api/waste/session/weigh`          | sensor   | header `x-sensor-key` · `{ session_id, grams, sensor_id? }` |
| POST   | `/api/waste/session/confirm`        | user     | `{ session_id }` → record           |
| GET    | `/api/waste/my/week`                | user     | 7-day daily totals                  |
| GET    | `/api/waste/my/stats`               | user     | summary stats                       |
| GET    | `/api/waste/my/history`             | user     | paginated list                      |
| GET    | `/api/waste/admin/overview`         | admin    | trends, top wasters                 |
| GET    | `/api/waste/admin/students`         | admin    | per-student totals + risk           |
| GET    | `/api/waste/admin/export`           | admin    | CSV download · `?since=&until=&user_id=` |
| GET    | `/api/meetings`                     | admin    | all meetings                        |
| POST   | `/api/meetings`                     | admin    | create meeting (sends email/SMS)    |
| GET    | `/api/meetings/my`                  | user     | own meetings                        |
| PATCH  | `/api/meetings/{id}`                | admin    | update                              |
| DELETE | `/api/meetings/{id}`                | admin    | cancel                              |
| GET    | `/api/users`                        | admin    | list users                          |
| POST   | `/api/users`                        | admin    | create user                         |
| GET    | `/api/users/resolve-qr/{token}`     | sensor   | resolve QR token                    |
| POST   | `/api/users/{id}/toggle`            | admin    | activate / deactivate user          |

## Required environment variables

| Variable                       | Required | What for                          |
| ------------------------------ | -------- | --------------------------------- |
| `SUPABASE_URL`                 | yes      | Your Supabase project URL         |
| `SUPABASE_SERVICE_ROLE_KEY`    | yes      | Service-role secret               |
| `JWT_SECRET`                   | yes      | Sign user JWTs (32+ chars)        |
| `SENSOR_API_KEY`               | yes      | Shared secret with the IoT scale  |
| `RESEND_API_KEY`               | optional | Email notifications (Resend)      |
| `NOTIFY_FROM_EMAIL`            | optional | Sender, default `onboarding@resend.dev` |
| `TWILIO_ACCOUNT_SID`           | optional | SMS notifications (Twilio)        |
| `TWILIO_AUTH_TOKEN`            | optional | SMS notifications                 |
| `TWILIO_FROM_NUMBER`           | optional | Verified Twilio phone number      |

> Email/SMS are completely optional. If not set, meetings still save normally — only the notification step is skipped.

## IoT sensor integration

Either flash the included **`firmware/esp32_sensor.ino`** to an ESP32 + HX711 load cell (see `firmware/README.md`), or have any other client POST:

```bash
curl -X POST https://<your-app>.vercel.app/api/waste/session/weigh \
  -H "Content-Type: application/json" \
  -H "x-sensor-key: <SENSOR_API_KEY>" \
  -d '{ "session_id": "<uuid>", "grams": 78.4, "sensor_id": "kitchen-scale-01" }'
```

## Public noticeboard

Open `https://<your-app>.vercel.app/leaderboard.html` — a full-screen, no-login leaderboard for a wall-mounted screen or a noticeboard QR. The Admin Overview page has a one-click **Print noticeboard QR** button that opens a print-ready A5 poster with the QR.

## Deploy in 3 steps

See [SETUP.md](./SETUP.md) for the full walkthrough. TL;DR:

1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
2. Push this repo to GitHub.
3. Import on Vercel and set the 4 required env vars (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `SENSOR_API_KEY`); add `RESEND_API_KEY` / Twilio vars if you want notifications.

That's it.
