// api/waste/admin/students.js — Per-student totals for risk classification (admin only).
const { supabase } = require('../../_supabase');
const { applyCors, requireAdmin } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAdmin(req, res);
  if (!auth) return;

  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const { data: students, error } = await supabase
    .from('users')
    .select('id, username, full_name, email, daily_goal_grams, is_active')
    .eq('role', 'student')
    .order('full_name');
  if (error) return res.status(500).json({ error: error.message });

  const ids = (students || []).map(s => s.id);
  let totals = {};
  if (ids.length) {
    const { data: recs, error: rErr } = await supabase
      .from('waste_records').select('user_id, grams')
      .in('user_id', ids).gte('recorded_at', since.toISOString());
    if (rErr) return res.status(500).json({ error: rErr.message });
    for (const r of recs || []) {
      const t = totals[r.user_id] || (totals[r.user_id] = { grams: 0, count: 0 });
      t.grams += Number(r.grams);
      t.count += 1;
    }
  }

  const rows = (students || []).map(s => {
    const t = totals[s.id] || { grams: 0, count: 0 };
    const goal_week = (s.daily_goal_grams || 100) * 7;
    let risk = 'low';
    if (t.grams > goal_week) risk = 'high';
    else if (t.grams > goal_week * 0.7) risk = 'medium';
    return {
      ...s,
      week_grams: Math.round(t.grams),
      meal_count: t.count,
      risk,
    };
  });

  return res.status(200).json({ students: rows });
};
