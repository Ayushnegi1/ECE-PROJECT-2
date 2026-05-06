// api/waste/session/confirm.js — Student confirms weighed session -> writes waste_records.
const { supabase } = require('../../_supabase');
const { applyCors, requireAuth, readBody } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const auth = requireAuth(req, res);
  if (!auth) return;

  const { session_id, sensor_id, notes } = await readBody(req);
  if (!session_id) return res.status(400).json({ error: 'session_id required' });

  const { data: session, error: sErr } = await supabase
    .from('sensor_sessions').select('*').eq('id', session_id).maybeSingle();
  if (sErr) return res.status(500).json({ error: sErr.message });
  if (!session) return res.status(404).json({ error: 'Session not found' });

  if (auth.role !== 'admin' && auth.sub !== session.user_id) {
    return res.status(403).json({ error: 'Not your session' });
  }
  if (session.status !== 'weighed') {
    return res.status(409).json({ error: `Session must be weighed first (current: ${session.status})` });
  }

  const { data: record, error: rErr } = await supabase
    .from('waste_records')
    .insert({
      user_id: session.user_id,
      grams: session.grams,
      meal_type: session.meal_type,
      sensor_id: sensor_id || null,
      notes: notes || null,
    })
    .select('*').single();
  if (rErr) return res.status(500).json({ error: rErr.message });

  await supabase
    .from('sensor_sessions')
    .update({ status: 'confirmed', confirmed_at: new Date().toISOString() })
    .eq('id', session_id);

  return res.status(201).json({ record });
};
