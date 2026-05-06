// api/meetings/index.js — GET (admin: all) / POST (admin: create + notify).
const { supabase } = require('../_supabase');
const { applyCors, requireAdmin, readBody } = require('../_helpers');
const { sendEmail, sendSms, meetingEmail, meetingSms } = require('../_notify');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method === 'GET') {
    const auth = requireAdmin(req, res);
    if (!auth) return;
    const { data, error } = await supabase
      .from('meetings')
      .select('*, student:student_id(id, username, full_name, email, phone), admin:admin_id(id, username, full_name)')
      .order('scheduled_at', { ascending: true });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ meetings: data || [] });
  }

  if (req.method === 'POST') {
    const auth = requireAdmin(req, res);
    if (!auth) return;
    const { student_id, scheduled_at, topic, location, notes } = await readBody(req);
    if (!student_id || !scheduled_at || !topic) {
      return res.status(400).json({ error: 'student_id, scheduled_at, topic required' });
    }
    const { data: meeting, error } = await supabase
      .from('meetings')
      .insert({
        student_id, admin_id: auth.sub,
        scheduled_at, topic,
        location: location || 'Warden Office',
        notes: notes || null,
      })
      .select('*, student:student_id(id, username, full_name, email, phone)').single();
    if (error) return res.status(500).json({ error: error.message });

    // Fire-and-await notifications (Vercel kills background work after response).
    const notify = { email: null, sms: null };
    if (meeting.student?.email) {
      const tpl = meetingEmail(meeting.student, meeting);
      notify.email = await sendEmail({ to: meeting.student.email, ...tpl });
    }
    if (meeting.student?.phone) {
      notify.sms = await sendSms({ to: meeting.student.phone, body: meetingSms(meeting.student, meeting) });
    }
    return res.status(201).json({ meeting, notify });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
