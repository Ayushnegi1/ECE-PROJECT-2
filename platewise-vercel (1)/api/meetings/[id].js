// api/meetings/[id].js — PATCH (admin: update status / fields), DELETE (admin: cancel).
const { supabase } = require('../_supabase');
const { applyCors, requireAdmin, readBody } = require('../_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const auth = requireAdmin(req, res);
  if (!auth) return;

  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'id required' });

  if (req.method === 'PATCH') {
    const body = await readBody(req);
    const allowed = ['scheduled_at', 'topic', 'location', 'notes', 'status'];
    const update = {};
    for (const k of allowed) if (body[k] !== undefined) update[k] = body[k];
    if (!Object.keys(update).length) return res.status(400).json({ error: 'No fields to update' });
    const { data, error } = await supabase
      .from('meetings').update(update).eq('id', id).select('*').single();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ meeting: data });
  }

  if (req.method === 'DELETE') {
    const { error } = await supabase.from('meetings').delete().eq('id', id);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
