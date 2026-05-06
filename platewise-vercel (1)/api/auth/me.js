// api/auth/me.js — Returns current user from JWT.
const { supabase } = require('../_supabase');
const { applyCors, requireAuth } = require('../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAuth(req, res);
  if (!auth) return;

  const { data: user, error } = await supabase
    .from('users')
    .select('id, username, full_name, email, role, qr_token, daily_goal_grams, is_active, created_at')
    .eq('id', auth.sub)
    .maybeSingle();

  if (error) return res.status(500).json({ error: error.message });
  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.status(200).json({ user });
};
