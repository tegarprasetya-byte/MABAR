// Email provider: Brevo transactional email REST API (Node 18+).
async function sendResetCode(email, code) {
  const key = process.env.BREVO_API_KEY;
  const sender = process.env.RESET_SENDER_EMAIL;
  if (!key || !sender) throw new Error('Reset email service is not configured');
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: { email: sender, name: 'MABAR' }, to: [{ email }], subject: 'Kode reset kata sandi MABAR', textContent: 'Kode OTP MABAR: ' + code + '. Berlaku 10 menit. Jangan bagikan kode ini.' }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Email delivery failed');
}
module.exports = { sendResetCode };
