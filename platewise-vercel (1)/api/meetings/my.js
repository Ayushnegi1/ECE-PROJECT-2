// api/meetings/my.js — Logged-in student's own meetings.
const { supabase } = require('../_supabase');
const { applyCors, requireAuth } = require('../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAuth(req, res);
  if (!auth) return;

  const { data, error } = await supabase
    .from('meetings')
    .select('*, admin:admin_id(id, username, full_name)')
    .eq('student_id', auth.sub)
    .order('scheduled_at', { ascending: true });
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ meetings: data || [] });
};
