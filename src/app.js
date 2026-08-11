const path = require('node:path');
const cookieParser = require('cookie-parser');
const express = require('express');
const {
  clearSessionCookie,
  isValidToken,
  passwordMatches,
  requireTeacher,
  setSessionCookie,
} = require('./auth');
const sheets = require('./sheets');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '..', 'public')));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function validSlug(value) {
  return /^[a-z0-9][a-z0-9-]{1,39}$/.test(value);
}

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/materias/:slug', asyncRoute(async (req, res) => {
  const subject = await sheets.findSubject(req.params.slug);
  if (!subject) return res.status(404).json({ error: 'La materia no existe o no está habilitada.' });
  res.json({ slug: subject.slug, name: subject.name });
}));

app.post('/api/materias/:slug/asistencia', asyncRoute(async (req, res) => {
  const dni = sheets.normalizeDni(req.body.dni);
  if (dni.length < 7 || dni.length > 9) {
    return res.status(400).json({ error: 'Ingresá un DNI válido, sin puntos.' });
  }
  const subject = await sheets.findSubject(req.params.slug);
  if (!subject) return res.status(404).json({ error: 'La materia no existe o no está habilitada.' });
  const student = await sheets.findStudent(subject, dni);
  if (!student) return res.status(404).json({ error: 'El DNI no figura en el listado de esta materia.' });
  const attendance = await sheets.recordAttendance(subject, student);
  res.json({
    ok: true,
    duplicate: attendance.duplicate,
    date: attendance.date,
    student: { name: student.name },
    subject: { name: subject.name },
  });
}));

app.get('/api/docentes/sesion', (req, res) => {
  res.json({ authenticated: isValidToken(req.cookies?.asistencia_docente) });
});

app.post('/api/docentes/login', (req, res) => {
  if (!passwordMatches(req.body.password)) return res.status(401).json({ error: 'Contraseña incorrecta.' });
  setSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/docentes/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/docentes/materias', requireTeacher, asyncRoute(async (req, res) => {
  res.json({ subjects: await sheets.listSubjects({ includeInactive: true }) });
}));

app.put('/api/docentes/materias', requireTeacher, asyncRoute(async (req, res) => {
  if (!Array.isArray(req.body.subjects) || req.body.subjects.length > 100) {
    return res.status(400).json({ error: 'La lista de materias no es válida.' });
  }
  const subjects = req.body.subjects.map((subject) => ({
    slug: String(subject.slug || '').trim().toLowerCase(),
    name: String(subject.name || '').trim(),
    spreadsheetId: String(subject.spreadsheetId || '').trim(),
    studentsSheet: String(subject.studentsSheet || 'Alumnos').trim(),
    attendanceSheet: String(subject.attendanceSheet || 'Asistencia').trim(),
    active: Boolean(subject.active),
  }));
  const invalid = subjects.find((subject) => !validSlug(subject.slug)
    || !subject.name || !subject.spreadsheetId || !subject.studentsSheet || !subject.attendanceSheet);
  if (invalid) return res.status(400).json({ error: 'Revisá los datos: la sigla usa letras, números o guiones y todos los campos son obligatorios.' });
  if (new Set(subjects.map((subject) => subject.slug)).size !== subjects.length) {
    return res.status(400).json({ error: 'No puede haber siglas repetidas.' });
  }
  await sheets.saveSubjects(subjects);
  res.json({ ok: true });
}));

app.get('/docentes', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'docentes.html')));

app.get('/:slug', (req, res, next) => {
  if (req.params.slug === 'api' || req.params.slug.includes('.')) return next();
  res.sendFile(path.join(__dirname, '..', 'public', 'asistencia.html'));
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Recurso no encontrado.' });
  res.status(404).sendFile(path.join(__dirname, '..', 'public', '404.html'));
});

app.use((error, req, res, next) => {
  console.error(error);
  const googleMessage = error?.response?.data?.error?.message;
  const message = process.env.NODE_ENV === 'production'
    ? 'No pudimos completar la operación. Avisale al docente.'
    : (googleMessage || error.message || 'Error inesperado.');
  res.status(500).json({ error: message });
});

module.exports = app;
