// api/auth/change-password.js — Change current user's password.
const bcrypt = require('bcryptjs');
const { supabase } = require('../_supabase');
const { applyCors, requireAuth, readBody } = require('../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const auth = requireAuth(req, res);
  if (!auth) return;

  const { current_password, new_password } = await readBody(req);
  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'current_password and new_password required' });
  }
  if (String(new_password).length < 6) {
    return res.status(400).json({ error: 'new_password must be at least 6 characters' });
  }

  const { data: user, error } = await supabase
    .from('users').select('*').eq('id', auth.sub).maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const ok = await bcrypt.compare(current_password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Current password is incorrect' });

  const password_hash = await bcrypt.hash(new_password, 10);
  const { error: upErr } = await supabase
    .from('users').update({ password_hash }).eq('id', auth.sub);
  if (upErr) return res.status(500).json({ error: upErr.message });

  return res.status(200).json({ ok: true });
};
