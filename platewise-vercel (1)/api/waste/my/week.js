// api/waste/my/week.js — Last 7 days of waste totals for the logged-in student.
const { supabase } = require('../../_supabase');
const { applyCors, requireAuth } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAuth(req, res);
  if (!auth) return;

  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from('waste_records')
    .select('grams, recorded_at, meal_type')
    .eq('user_id', auth.sub)
    .gte('recorded_at', since.toISOString())
    .order('recorded_at', { ascending: true });
  if (error) return res.status(500).json({ error: error.message });

  // Aggregate per local day
  const buckets = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    buckets[key] = { date: key, grams: 0, count: 0 };
  }
  for (const r of data || []) {
    const key = new Date(r.recorded_at).toISOString().slice(0, 10);
    if (!buckets[key]) buckets[key] = { date: key, grams: 0, count: 0 };
    buckets[key].grams += Number(r.grams);
    buckets[key].count += 1;
  }
  const days = Object.values(buckets).sort((a, b) => a.date.localeCompare(b.date));
  return res.status(200).json({ days });
};
