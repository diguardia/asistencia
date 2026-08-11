const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SESSION_SECRET = 'test-secret-that-is-long-enough';
process.env.TEACHER_PASSWORD = 'docente';

const { isValidToken, passwordMatches, setSessionCookie } = require('../src/auth');

test('valida la contraseña configurada', () => {
  assert.equal(passwordMatches('docente'), true);
  assert.equal(passwordMatches('incorrecta'), false);
});

test('crea un token de sesión válido', () => {
  let cookie;
  setSessionCookie({ cookie: (name, value) => { cookie = { name, value }; } });
  assert.equal(cookie.name, 'asistencia_docente');
  assert.equal(isValidToken(cookie.value), true);
  assert.equal(isValidToken(`${cookie.value}alterado`), false);
});
