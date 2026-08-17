const test = require('node:test');
const assert = require('node:assert/strict');

const { localDateParts, normalizeDni, parseSubjectRow } = require('../src/sheets');

test('normaliza DNI con puntos y espacios', () => {
  assert.equal(normalizeDni(' 40.123.456 '), '40123456');
});

test('lee la configuración de trabajos y entregas en la planilla maestra', () => {
  assert.deepEqual(parseSubjectRow(['dad1', 'Diseño y Arquitectura', 'abc123', 'Alumnos', 'Asistencia', 'Tareas', 'Entregas', 'SI']), {
    slug: 'dad1',
    name: 'Diseño y Arquitectura',
    spreadsheetId: 'abc123',
    studentsSheet: 'Alumnos',
    attendanceSheet: 'Asistencia',
    tasksSheet: 'Tareas',
    submissionsSheet: 'Entregas',
    active: true,
  });
});

test('calcula la fecha en la zona horaria configurada', () => {
  process.env.APP_TIMEZONE = 'America/Argentina/Buenos_Aires';
  assert.equal(localDateParts(new Date('2026-08-11T01:30:00.000Z')), '2026-08-10');
});
