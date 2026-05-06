// api/waste/session/weigh.js — IoT sensor posts weight for a session. Auth via x-sensor-key header.
const { supabase } = require('../../_supabase');
const { applyCors, requireSensorKey, readBody } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!requireSensorKey(req, res)) return;

  const { session_id, grams, sensor_id } = await readBody(req);
  if (!session_id || grams == null) {
    return res.status(400).json({ error: 'session_id and grams required' });
  }
  const g = Number(grams);
  if (!Number.isFinite(g) || g < 0 || g > 5000) {
    return res.status(400).json({ error: 'grams must be a number between 0 and 5000' });
  }

  const { data: session, error: sErr } = await supabase
    .from('sensor_sessions').select('*').eq('id', session_id).maybeSingle();
  if (sErr) return res.status(500).json({ error: sErr.message });
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (session.status !== 'awaiting_weight') {
    return res.status(409).json({ error: `Session is in status ${session.status}` });
  }

  const { data: updated, error: uErr } = await supabase
    .from('sensor_sessions')
    .update({
      grams: g,
      status: 'weighed',
      weighed_at: new Date().toISOString(),
    })
    .eq('id', session_id)
    .select('*').single();
  if (uErr) return res.status(500).json({ error: uErr.message });

  // Stash sensor_id on the session row via notes? Simpler: include in confirm step.
  return res.status(200).json({ session: updated, sensor_id: sensor_id || null });
};
