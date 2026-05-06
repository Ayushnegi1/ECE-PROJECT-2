// api/waste/admin/export.js — CSV export of waste records (admin only).
// Optional query params: ?since=YYYY-MM-DD&until=YYYY-MM-DD&user_id=<uuid>
const { supabase } = require('../../_supabase');
const { applyCors, requireAdmin } = require('../../_helpers');

function csvEscape(v) {
  if (v == null) return '';
  const s = String(v);
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAdmin(req, res);
  if (!auth) return;

  const { since, until, user_id } = req.query || {};
  let q = supabase
    .from('waste_records')
    .select('id, grams, meal_type, recorded_at, sensor_id, notes, user:user_id(username, full_name, email)')
    .order('recorded_at', { ascending: false })
    .limit(10000);
  if (since) q = q.gte('recorded_at', new Date(since).toISOString());
  if (until) {
    const u = new Date(until); u.setDate(u.getDate() + 1);
    q = q.lt('recorded_at', u.toISOString());
  }
  if (user_id) q = q.eq('user_id', user_id);

  const { data, error } = await q;
  if (error) return res.status(500).json({ error: error.message });

  const rows = [
    ['record_id', 'recorded_at', 'username', 'full_name', 'email', 'grams', 'meal_type', 'sensor_id', 'notes'],
    ...(data || []).map(r => [
      r.id, r.recorded_at, r.user?.username, r.user?.full_name, r.user?.email,
      r.grams, r.meal_type, r.sensor_id, r.notes,
    ]),
  ];
  const csv = rows.map(r => r.map(csvEscape).join(',')).join('\n');
  const filename = `platewise-waste-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(csv);
};
