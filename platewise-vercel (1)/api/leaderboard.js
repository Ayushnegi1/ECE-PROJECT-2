// api/leaderboard.js — Public weekly sustainability leaderboard.
// No auth required so it can be displayed on a noticeboard via QR.
const { supabase } = require('./_supabase');
const { applyCors } = require('./_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const { data: students, error: sErr } = await supabase
    .from('users')
    .select('id, full_name, username, daily_goal_grams')
    .eq('role', 'student').eq('is_active', true);
  if (sErr) return res.status(500).json({ error: sErr.message });

  const ids = students.map(s => s.id);
  if (!ids.length) return res.status(200).json({ since: since.toISOString(), greenest: [], biggest_savers: [], total_meals: 0 });

  const { data: recs, error: rErr } = await supabase
    .from('waste_records').select('user_id, grams').in('user_id', ids).gte('recorded_at', since.toISOString());
  if (rErr) return res.status(500).json({ error: rErr.message });

  const tally = {};
  for (const r of recs || []) {
    const t = tally[r.user_id] || (tally[r.user_id] = { grams: 0, count: 0 });
    t.grams += Number(r.grams);
    t.count += 1;
  }

  const ranked = students.map(s => {
    const t = tally[s.id] || { grams: 0, count: 0 };
    const goal_week = (s.daily_goal_grams || 100) * 7;
    const saved = Math.max(0, goal_week - t.grams);
    return {
      first_name: s.full_name.split(' ')[0],
      initials: s.full_name.split(' ').map(p => p[0]).slice(0, 2).join(''),
      week_grams: Math.round(t.grams),
      meal_count: t.count,
      goal_week_grams: goal_week,
      grams_saved: Math.round(saved),
    };
  }).filter(r => r.meal_count > 0); // only people who actually ate

  const greenest = [...ranked].sort((a, b) => a.week_grams - b.week_grams).slice(0, 10);
  const biggest_savers = [...ranked].sort((a, b) => b.grams_saved - a.grams_saved).slice(0, 5);
  const total_grams = ranked.reduce((s, r) => s + r.week_grams, 0);
  const total_meals = ranked.reduce((s, r) => s + r.meal_count, 0);

  // 24h cache for noticeboard refreshes
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).json({
    since: since.toISOString(),
    week_label: `${since.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – today`,
    total_meals,
    total_grams,
    avg_per_meal: total_meals ? Math.round(total_grams / total_meals) : 0,
    participants: ranked.length,
    greenest,
    biggest_savers,
  });
};
