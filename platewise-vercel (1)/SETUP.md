# PlateWise — Setup & Deployment

Time required: ~10 minutes. Add another ~5 min for email / SMS / hardware.

---

## 1. Create the Supabase project

1. Go to <https://supabase.com> → **New project**.
2. Pick a strong database password (save it; the API doesn't use it directly).
3. Wait ~1 minute for the project to be provisioned.

### Run the schema

1. **SQL Editor → New query** in the Supabase dashboard.
2. Open `supabase/schema.sql` from this repo, copy the **entire** contents and paste.
3. Click **Run**.
4. You should see `PlateWise schema ready: 8 users seeded.`

> ℹ The schema is idempotent — running it again on an existing project will not duplicate users or data.

### Grab the API keys

1. **Project Settings → API**.
2. Copy **Project URL** → `SUPABASE_URL`.
3. Reveal and copy the **service_role** secret → `SUPABASE_SERVICE_ROLE_KEY`.
   (Never expose this in the browser; only the server uses it.)

---

## 2. Push this folder to GitHub

The repo root must contain `api/`, `frontend/`, `firmware/`, `vercel.json`, `package.json` directly — **do not** nest it inside an extra folder.

```bash
cd platewise
git init
git add .
git commit -m "PlateWise initial commit"
git branch -M main
git remote add origin https://github.com/<you>/platewise.git
git push -u origin main
```

---

## 3. Deploy to Vercel

1. <https://vercel.com> → **Add New… → Project** → import your repo.
2. **Framework preset:** Other (leave defaults).
3. **Root Directory:** leave blank.
4. Open **Environment Variables** and add the 4 required ones:

   | Name                          | Value                                                |
   | ----------------------------- | ---------------------------------------------------- |
   | `SUPABASE_URL`                | from Supabase → Settings → API                       |
   | `SUPABASE_SERVICE_ROLE_KEY`   | from Supabase → Settings → API (service_role secret) |
   | `JWT_SECRET`                  | any 32+ char random string                           |
   | `SENSOR_API_KEY`              | any secret string; flash this into your IoT scale    |

5. Click **Deploy**.

After ~1 minute your URL is live: `https://<project>.vercel.app`.

---

## 4. (Optional) Email notifications via Resend

1. Sign up free at <https://resend.com> → **API Keys** → **Create API Key**.
2. Copy the key (`re_…`) and add to Vercel as `RESEND_API_KEY`.
3. (Optional) Verify your sending domain → set `NOTIFY_FROM_EMAIL` to `Notifier <noreply@yourdomain.com>`. Until you do, emails come from the shared Resend sandbox `onboarding@resend.dev` (which only delivers to *your own* signup email — handy for testing).
4. Redeploy or push any change. Done — every new meeting now sends an email if the student has one on file.

## 5. (Optional) SMS notifications via Twilio

1. Sign up at <https://twilio.com>, buy/verify a phone number.
2. Console → **Account Info** → copy SID and Auth Token.
3. Add to Vercel:
   - `TWILIO_ACCOUNT_SID`
   - `TWILIO_AUTH_TOKEN`
   - `TWILIO_FROM_NUMBER` (e.g. `+15551234567`)
4. Make sure your students have international-format `phone` values (`+91…` etc.) in the `users` table.

## 6. Smoke test

1. Open the URL → green PlateWise login.
2. Sign in with `student` / `pass123` → dashboard with 7-day chart.
3. Sign out → sign in with `admin` / `admin123` → admin overview.
4. Click **⬇ Export CSV** → date pickers → download → opens in any spreadsheet app.
5. Click **🪧 Print noticeboard QR** → preview → **Print poster** opens a print dialog with an A5 poster.
6. Open `https://<project>.vercel.app/leaderboard.html` directly → public weekly leaderboard.
7. `https://<project>.vercel.app/api/health` → `{"ok":true,...}`.

---

## 7. Local dev (optional)

```bash
npm install
npm install -g vercel
cp .env.example .env.local      # fill in the same vars
vercel dev                      # → http://localhost:3000
```

---

## 8. Wiring the real IoT sensor

See [`firmware/README.md`](./firmware/README.md) for the full ESP32 + HX711 build:

```
Phone / kiosk     ──▶  POST /api/waste/session/start  ─→  session_id
Phone / kiosk     ──▶  POST http://<esp32-ip>/weigh    { session_id }
ESP32             ──▶  reads stable weight from HX711
ESP32             ──▶  POST https://<your-app>.vercel.app/api/waste/session/weigh
                       headers: x-sensor-key
Phone / kiosk     ──▶  POST /api/waste/session/confirm
```

If you don't have the hardware yet, the **Simulate scan** button on the in-app
"Scan & Weigh" page lets you walk the entire end-to-end flow with mock data so
you can demo the project right after deploying.

---

## 9. Custom domain

In Vercel → Project Settings → Domains, add your domain. Done.

---

## Troubleshooting

| Symptom | Fix |
| ------- | --- |
| `404 NOT_FOUND` on root | Repo is nested. Move `api/`, `frontend/`, etc. to repo root. |
| `Invalid credentials` | Schema not run, or you used a custom password. Re-run `supabase/schema.sql`. |
| `SENSOR_API_KEY not configured` | Add the env var on Vercel and redeploy. |
| Camera blocked on phone | Browsers require HTTPS. Vercel URLs are HTTPS — good to go. |
| Email "from" rejected | Either verify a domain on Resend or use the default `onboarding@resend.dev`. |
| Twilio `21659` | The "From" number isn't enabled for the country you're sending to. |
| ESP32 can't reach Vercel | The included sketch sets `tls.setInsecure()` for ease of demo — that disables certificate verification. For production, pin Vercel's CA chain. |
