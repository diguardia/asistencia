const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

const testPassword = randomBytes(24).toString('hex');
process.env.SESSION_SECRET = randomBytes(32).toString('hex');
process.env.TEACHER_PASSWORD = testPassword;

const { isValidToken, passwordMatches, setSessionCookie } = require('../src/auth');

test('valida la contraseña configurada', () => {
  assert.equal(passwordMatches(testPassword), true);
  assert.equal(passwordMatches('incorrecta'), false);
});

test('crea un token de sesión válido', () => {
  let cookie;
  setSessionCookie({ cookie: (name, value) => { cookie = { name, value }; } });
  assert.equal(cookie.name, 'asistencia_docente');
  assert.equal(isValidToken(cookie.value), true);
  assert.equal(isValidToken(`${cookie.value}alterado`), false);
});
