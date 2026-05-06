// api/_notify.js — Optional email (Resend) + SMS (Twilio) notifications.
// Both are no-ops if their env vars are not configured, so the rest of the API
// keeps working unchanged.

async function sendEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM_EMAIL || 'PlateWise <onboarding@resend.dev>';
  if (!apiKey || !to) return { skipped: true, reason: 'no RESEND_API_KEY or recipient' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ from, to, subject, html, text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.message || `Resend ${res.status}` };
    return { ok: true, id: data.id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function sendSms({ to, body }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from || !to) return { skipped: true };
  try {
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const params = new URLSearchParams({ To: to, From: from, Body: body });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.message || `Twilio ${res.status}` };
    return { ok: true, sid: data.sid };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function meetingEmail(student, meeting) {
  const when = new Date(meeting.scheduled_at).toLocaleString(undefined, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
  });
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#14201a">
      <div style="background:#0f6e3d;color:#fff;padding:18px 22px;border-radius:14px 14px 0 0">
        <div style="font-size:.8rem;letter-spacing:.2em;opacity:.85">PLATEWISE</div>
        <h1 style="margin:6px 0 0;font-size:1.5rem">You have a new meeting</h1>
      </div>
      <div style="background:#fff;border:1px solid #e3e0d4;border-top:0;padding:22px;border-radius:0 0 14px 14px">
        <p>Hi ${student.full_name},</p>
        <p>Your warden has scheduled a meeting with you:</p>
        <table style="width:100%;border-collapse:collapse;margin:14px 0">
          <tr><td style="padding:8px 0;color:#5b6b62;width:120px">When</td><td><strong>${when}</strong></td></tr>
          <tr><td style="padding:8px 0;color:#5b6b62">Topic</td><td>${meeting.topic}</td></tr>
          <tr><td style="padding:8px 0;color:#5b6b62">Location</td><td>${meeting.location || 'Warden Office'}</td></tr>
          ${meeting.notes ? `<tr><td style="padding:8px 0;color:#5b6b62">Notes</td><td>${meeting.notes}</td></tr>` : ''}
        </table>
        <p style="color:#5b6b62;font-size:.9rem">Open PlateWise to see all your meetings.</p>
      </div>
    </div>`;
  const text = `Hi ${student.full_name},\n\nYour warden scheduled a meeting:\n\nWhen: ${when}\nTopic: ${meeting.topic}\nLocation: ${meeting.location || 'Warden Office'}\n${meeting.notes ? '\nNotes: ' + meeting.notes : ''}\n\n— PlateWise`;
  return { subject: `Meeting scheduled: ${meeting.topic}`, html, text };
}

function meetingSms(student, meeting) {
  const when = new Date(meeting.scheduled_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `PlateWise: ${student.full_name.split(' ')[0]}, your warden meeting "${meeting.topic}" is on ${when} at ${meeting.location || 'Warden Office'}.`;
}

module.exports = { sendEmail, sendSms, meetingEmail, meetingSms };
