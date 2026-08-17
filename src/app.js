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
const { isEvidenceType, isHttpUrl } = require('./validators');
const crypto = require('node:crypto');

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

app.get('/api/materias/:slug/trabajos', asyncRoute(async (req, res) => {
  const subject = await sheets.findSubject(req.params.slug);
  if (!subject) return res.status(404).json({ error: 'La materia no existe o no está habilitada.' });
  res.json({
    subject: { slug: subject.slug, name: subject.name },
    tasks: await sheets.listTasks(subject),
    authorshipStatement: sheets.AUTHORSHIP_STATEMENT,
  });
}));

app.post('/api/materias/:slug/entregas', asyncRoute(async (req, res) => {
  const dni = sheets.normalizeDni(req.body.dni);
  const taskCode = String(req.body.taskCode || '').trim().toUpperCase();
  const evidenceType = String(req.body.evidenceType || '').trim().toLowerCase();
  const primaryUrl = String(req.body.primaryUrl || '').trim();
  const additionalUrl = String(req.body.additionalUrl || '').trim();
  const comment = String(req.body.comment || '').trim();

  if (dni.length < 7 || dni.length > 9) return res.status(400).json({ error: 'Ingresá un DNI válido.' });
  if (!taskCode) return res.status(400).json({ error: 'Elegí un trabajo semanal.' });
  if (!isEvidenceType(evidenceType)) return res.status(400).json({ error: 'Elegí un tipo de evidencia válido.' });
  if (!isHttpUrl(primaryUrl)) return res.status(400).json({ error: 'Ingresá un enlace principal válido, comenzando con http:// o https://.' });
  if (additionalUrl && !isHttpUrl(additionalUrl)) return res.status(400).json({ error: 'El enlace adicional no es válido.' });
  if (primaryUrl.length > 2048 || additionalUrl.length > 2048 || comment.length > 1000) {
    return res.status(400).json({ error: 'Uno de los campos supera la longitud permitida.' });
  }
  if (req.body.authorshipAccepted !== true) {
    return res.status(400).json({ error: 'Debés aceptar la declaración de autoría.' });
  }

  const subject = await sheets.findSubject(req.params.slug);
  if (!subject) return res.status(404).json({ error: 'La materia no existe o no está habilitada.' });
  const student = await sheets.findStudent(subject, dni);
  if (!student) return res.status(404).json({ error: 'El DNI no figura en el listado de esta materia.' });
  const task = (await sheets.listTasks(subject)).find((candidate) => candidate.code === taskCode);
  if (!task) return res.status(404).json({ error: 'El trabajo no existe o no está habilitado.' });

  const result = await sheets.recordSubmission(subject, student, task, {
    id: crypto.randomUUID(), evidenceType, primaryUrl, additionalUrl, comment,
  });
  res.status(201).json({
    ok: true,
    submission: { id: result.id, date: result.date },
    student: { name: student.name },
    task: { code: task.code, title: task.title, modality: task.modality },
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
    tasksSheet: String(subject.tasksSheet || 'Trabajos').trim(),
    submissionsSheet: String(subject.submissionsSheet || 'Entregas').trim(),
    active: Boolean(subject.active),
  }));
  const invalid = subjects.find((subject) => !validSlug(subject.slug)
    || !subject.name || !subject.spreadsheetId || !subject.studentsSheet || !subject.attendanceSheet
    || !subject.tasksSheet || !subject.submissionsSheet);
  if (invalid) return res.status(400).json({ error: 'Revisá los datos: la sigla usa letras, números o guiones y todos los campos son obligatorios.' });
  if (new Set(subjects.map((subject) => subject.slug)).size !== subjects.length) {
    return res.status(400).json({ error: 'No puede haber siglas repetidas.' });
  }
  await sheets.saveSubjects(subjects);
  res.json({ ok: true });
}));

app.get('/docentes', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'docentes.html')));

app.get('/:slug/tareas', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'tareas.html'));
});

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
