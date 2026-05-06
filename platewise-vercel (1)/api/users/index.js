// api/users/index.js — GET (admin: list users) / POST (admin: create user).
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { supabase } = require('../_supabase');
const { applyCors, requireAdmin, readBody } = require('../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAdmin(req, res);
  if (!auth) return;

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('users')
      .select('id, username, full_name, email, role, qr_token, daily_goal_grams, is_active, created_at')
      .order('full_name');
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ users: data || [] });
  }

  if (req.method === 'POST') {
    const body = await readBody(req);
    const { username, password, full_name, email, phone, role, daily_goal_grams } = body;
    if (!username || !password || !full_name || !role) {
      return res.status(400).json({ error: 'username, password, full_name, role required' });
    }
    if (!['student', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'role must be student or admin' });
    }
    const password_hash = await bcrypt.hash(password, 10);
    const qr_token = role === 'student' ? `PW-${crypto.randomBytes(8).toString('hex').toUpperCase()}` : null;
    const { data, error } = await supabase
      .from('users')
      .insert({
        username: String(username).toLowerCase().trim(),
        password_hash, full_name,
        email: email || null,
        phone: phone || null,
        role, qr_token,
        daily_goal_grams: daily_goal_grams || 100,
      })
      .select('id, username, full_name, email, phone, role, qr_token, daily_goal_grams, is_active')
      .single();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ user: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
