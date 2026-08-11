const test = require('node:test');
const assert = require('node:assert/strict');

const { isEvidenceType, isHttpUrl } = require('../src/validators');

test('acepta solamente enlaces HTTP o HTTPS', () => {
  assert.equal(isHttpUrl('https://github.com/alumno/proyecto'), true);
  assert.equal(isHttpUrl('http://ejemplo.com'), true);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
  assert.equal(isHttpUrl('sin-protocolo.com'), false);
});

test('valida los tipos de evidencia admitidos', () => {
  assert.equal(isEvidenceType('repositorio'), true);
  assert.equal(isEvidenceType('VIDEO'), true);
  assert.equal(isEvidenceType('archivo'), false);
});
