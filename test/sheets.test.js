const test = require('node:test');
const assert = require('node:assert/strict');

const { localDateParts, normalizeDni } = require('../src/sheets');

test('normaliza DNI con puntos y espacios', () => {
  assert.equal(normalizeDni(' 40.123.456 '), '40123456');
});

test('calcula la fecha en la zona horaria configurada', () => {
  process.env.APP_TIMEZONE = 'America/Argentina/Buenos_Aires';
  assert.equal(localDateParts(new Date('2026-08-11T01:30:00.000Z')), '2026-08-10');
});
