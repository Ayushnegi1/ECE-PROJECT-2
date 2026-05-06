// api/waste/my/history.js — Paginated list of the student's own waste records.
const { supabase } = require('../../_supabase');
const { applyCors, requireAuth } = require('../../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAuth(req, res);
  if (!auth) return;

  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
  const offset = parseInt(req.query.offset, 10) || 0;

  const { data, error, count } = await supabase
    .from('waste_records')
    .select('id, grams, meal_type, recorded_at, sensor_id, notes', { count: 'exact' })
    .eq('user_id', auth.sub)
    .order('recorded_at', { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) return res.status(500).json({ error: error.message });

  return res.status(200).json({ records: data || [], total: count || 0, limit, offset });
};
