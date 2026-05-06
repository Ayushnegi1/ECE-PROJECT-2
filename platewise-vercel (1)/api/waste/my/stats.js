// api/waste/my/stats.js — Aggregate stats for the logged-in student.
const { supabase } = require('../../_supabase');
const { applyCors, requireAuth } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAuth(req, res);
  if (!auth) return;

  const { data: user, error: uErr } = await supabase
    .from('users').select('daily_goal_grams').eq('id', auth.sub).maybeSingle();
  if (uErr) return res.status(500).json({ error: uErr.message });

  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from('waste_records').select('grams, recorded_at')
    .eq('user_id', auth.sub).gte('recorded_at', since.toISOString());
  if (error) return res.status(500).json({ error: error.message });

  const total = (data || []).reduce((s, r) => s + Number(r.grams), 0);
  const count = (data || []).length;
  const avg = count ? total / count : 0;

  // Today
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const today = (data || []).filter(r => new Date(r.recorded_at) >= startOfDay)
    .reduce((s, r) => s + Number(r.grams), 0);

  const goal = user?.daily_goal_grams ?? 100;
  return res.status(200).json({
    week_total_grams: Math.round(total),
    week_avg_per_meal_grams: Math.round(avg),
    today_grams: Math.round(today),
    daily_goal_grams: goal,
    on_track: today <= goal,
    meal_count: count,
  });
};
