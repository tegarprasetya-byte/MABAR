// Jadwal kampus menggunakan WIB (UTC+7). Input HTML datetime-local tidak membawa timezone.
function validFutureWib(value, now = Date.now()) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const parsed = new Date(value + ':00+07:00');
  if (!Number.isFinite(parsed.getTime())) return false;
  const normalized = new Date(parsed.getTime() + 7 * 3600000).toISOString().slice(0,16);
  return normalized === value && parsed.getTime() > now;
}
module.exports = { validFutureWib };
