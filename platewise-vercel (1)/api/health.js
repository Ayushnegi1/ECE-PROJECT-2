// api/health.js — Simple health-check.
const { applyCors } = require('./_helpers');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  res.status(200).json({
    ok: true,
    service: 'platewise-api',
    time: new Date().toISOString(),
  });
};
