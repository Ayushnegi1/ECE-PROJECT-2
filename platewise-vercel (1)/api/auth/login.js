// api/auth/login.js — Username + password login, returns JWT.
const bcrypt = require('bcryptjs');
const { supabase } = require('../_supabase');
const { applyCors, signToken, readBody } = require('../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = await readBody(req);
  const { username, password } = body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'username and password required' });
  }

  const { data: user, error } = await supabase
    .from('users')
    .select('*')
    .eq('username', String(username).toLowerCase().trim())
    .maybeSingle();

  if (error) return res.status(500).json({ error: error.message });
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = signToken(user);
  return res.status(200).json({
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      qr_token: user.qr_token,
      daily_goal_grams: user.daily_goal_grams,
    },
  });
};
