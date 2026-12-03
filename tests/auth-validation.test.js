const test = require('node:test');
const assert = require('node:assert/strict');
const { validateLogin, validateResetEmail, validateResetPassword } = require('../middleware/authValidator');
function run(middleware, body) {
  let status = 200, passed = false;
  const res = { status(n) { status = n; return this; }, json() {} };
  middleware({ body }, res, () => { passed = true; });
  return { status, passed };
}
const valid = { username: 'student@example.com', verify: '012345', newPassword: 'passwordbaru', confirmPassword: 'passwordbaru' };
test('login accepts existing short demo passwords and normalized identifier', () => {
  assert.equal(run(validateLogin, { username: ' student@example.com ', password: '123' }).passed, true);
});
test('login rejects missing and malformed inputs', () => {
  for (const body of [undefined, {}, { username: {}, password: 'abc' }, { username: ' ', password: 'abc' }])
    assert.equal(run(validateLogin, body).status, 400);
});
test('reset requires actual email address', () => {
  assert.equal(run(validateResetEmail, valid).passed, true);
  assert.equal(run(validateResetEmail, { username: '2512345678' }).status, 400);
});
test('reset accepts six digits including leading zero', () => {
  assert.equal(run(validateResetPassword, valid).passed, true);
});
test('reset rejects old NPM verification and malformed OTP', () => {
  for (const verify of [undefined, 123456, '2512345678', '12345', 'abc123'])
    assert.equal(run(validateResetPassword, { ...valid, verify }).status, 400);
});
test('reset rejects mismatched, short and oversized passwords', () => {
  assert.equal(run(validateResetPassword, { ...valid, confirmPassword: 'different' }).status, 400);
  for (const password of ['123', ' ', 'x'.repeat(129)])
    assert.equal(run(validateResetPassword, { ...valid, newPassword: password, confirmPassword: password }).status, 400);
});
