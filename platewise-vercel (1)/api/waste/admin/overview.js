// api/waste/admin/overview.js — Campus-wide trends + top wasters (admin only).
const { supabase } = require('../../_supabase');
const { applyCors, requireAdmin } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAdmin(req, res);
  if (!auth) return;

  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const { data: records, error } = await supabase
    .from('waste_records')
    .select('grams, meal_type, recorded_at, user_id, users:user_id(username, full_name)')
    .gte('recorded_at', since.toISOString());
  if (error) return res.status(500).json({ error: error.message });

  // Per-day totals
  const byDay = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(since); d.setDate(since.getDate() + i);
    byDay[d.toISOString().slice(0, 10)] = 0;
  }
  // Per-meal totals
  const byMeal = { breakfast: 0, lunch: 0, snack: 0, dinner: 0 };
  // Per-user totals
  const byUser = {};

  for (const r of records || []) {
    const day = new Date(r.recorded_at).toISOString().slice(0, 10);
    if (byDay[day] != null) byDay[day] += Number(r.grams);
    if (r.meal_type && byMeal[r.meal_type] != null) byMeal[r.meal_type] += Number(r.grams);
    const u = byUser[r.user_id] || (byUser[r.user_id] = {
      user_id: r.user_id,
      username: r.users?.username,
      full_name: r.users?.full_name,
      grams: 0,
      count: 0,
    });
    u.grams += Number(r.grams);
    u.count += 1;
  }

  const top_wasters = Object.values(byUser)
    .sort((a, b) => b.grams - a.grams)
    .slice(0, 10)
    .map(u => ({ ...u, grams: Math.round(u.grams) }));

  const days = Object.entries(byDay)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, grams]) => ({ date, grams: Math.round(grams) }));

  const total_week = days.reduce((s, d) => s + d.grams, 0);

  return res.status(200).json({
    days,
    by_meal: Object.fromEntries(Object.entries(byMeal).map(([k, v]) => [k, Math.round(v)])),
    top_wasters,
    total_week_grams: total_week,
    active_students: Object.keys(byUser).length,
  });
};
