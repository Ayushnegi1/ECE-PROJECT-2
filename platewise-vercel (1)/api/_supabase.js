// api/_supabase.js — Shared Supabase admin client for all serverless functions.
const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.warn('[platewise] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars.');
}

const supabase = createClient(url || 'http://placeholder', serviceKey || 'placeholder', {
  auth: { autoRefreshToken: false, persistSession: false },
});

module.exports = { supabase };
