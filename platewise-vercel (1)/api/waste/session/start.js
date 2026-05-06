// api/waste/session/start.js — Student scans QR -> creates session awaiting sensor weight.
const { supabase } = require('../../_supabase');
const { applyCors, requireAuth, readBody } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const auth = requireAuth(req, res);
  if (!auth) return;

  const { qr_token, meal_type } = await readBody(req);
  if (!qr_token) return res.status(400).json({ error: 'qr_token required' });

  // Resolve QR -> user
  const { data: target, error: tErr } = await supabase
    .from('users').select('id, username, full_name, role').eq('qr_token', qr_token).maybeSingle();
  if (tErr) return res.status(500).json({ error: tErr.message });
  if (!target) return res.status(404).json({ error: 'QR token not recognised' });

  // Students may only scan their own QR; admins may scan anyone's (for kiosks).
  if (auth.role !== 'admin' && auth.sub !== target.id) {
    return res.status(403).json({ error: 'You can only start a session with your own QR.' });
  }

  // Cancel any prior open sessions for that user
  await supabase
    .from('sensor_sessions')
    .update({ status: 'cancelled' })
    .eq('user_id', target.id)
    .in('status', ['awaiting_weight', 'weighed']);

  const { data: session, error: sErr } = await supabase
    .from('sensor_sessions')
    .insert({
      user_id: target.id,
      meal_type: meal_type || inferMeal(),
      status: 'awaiting_weight',
    })
    .select('*').single();
  if (sErr) return res.status(500).json({ error: sErr.message });

  return res.status(201).json({
    session,
    student: { id: target.id, username: target.username, full_name: target.full_name },
  });
};

function inferMeal() {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 18) return 'snack';
  return 'dinner';
}
