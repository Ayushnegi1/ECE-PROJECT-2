// api/users/resolve-qr/[token].js — Sensor or kiosk: look up user by QR token.
const { supabase } = require('../../_supabase');
const { applyCors, requireSensorKey } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (!requireSensorKey(req, res)) return;

  const { token } = req.query;
  if (!token) return res.status(400).json({ error: 'token required' });

  const { data, error } = await supabase
    .from('users')
    .select('id, username, full_name, role, is_active')
    .eq('qr_token', token).maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  if (!data || !data.is_active) return res.status(404).json({ error: 'Not found' });
  return res.status(200).json({ user: data });
};
