// api/users/[id]/toggle.js — Admin: activate / deactivate a user.
const { supabase } = require('../../_supabase');
const { applyCors, requireAdmin, readBody } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const auth = requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  const { is_active } = await readBody(req);
  if (typeof is_active !== 'boolean') return res.status(400).json({ error: 'is_active boolean required' });

  const { data, error } = await supabase
    .from('users').update({ is_active }).eq('id', id)
    .select('id, username, is_active').single();
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ user: data });
};
