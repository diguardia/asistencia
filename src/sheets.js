const { google } = require('googleapis');

const CONFIG_SHEET = 'Materias';
const CONFIG_HEADERS = ['sigla', 'materia', 'spreadsheetId', 'alumnosSheet', 'asistenciasSheet', 'tasksSheet', 'submissionsSheet', 'activa'];
const ATTENDANCE_HEADERS = ['fechaHora', 'fecha', 'dni', 'nombre', 'materia', 'sigla'];
const TASK_HEADERS = ['codigo', 'titulo', 'modalidad', 'activa'];
const SUBMISSION_HEADERS = [
  'envioId', 'fechaHora', 'fecha', 'dni', 'alumno', 'trabajo', 'tituloTrabajo',
  'modalidad', 'tipoEvidencia', 'enlacePrincipal', 'enlaceAdicional', 'comentario',
  'autoriaAceptada', 'declaracionAutoria', 'materia', 'sigla',
];
const AUTHORSHIP_STATEMENT = 'Declaro que la evidencia presentada es de mi autoría o de mi grupo, y que identifiqué correctamente las fuentes y colaboraciones utilizadas.';

let sheetsClient;

function quoteSheet(name) {
  return `'${String(name).replaceAll("'", "''")}'`;
}

function getClient() {
  if (sheetsClient) return sheetsClient;
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!email || !privateKey) throw new Error('Faltan las credenciales de Google Sheets.');
  const auth = new google.auth.JWT({
    email,
    key: privateKey,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  sheetsClient = google.sheets({ version: 'v4', auth });
  return sheetsClient;
}

function configSpreadsheetId() {
  const id = process.env.CONFIG_SPREADSHEET_ID;
  if (!id) throw new Error('Falta CONFIG_SPREADSHEET_ID.');
  return id;
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function normalizeDni(value) {
  return String(value ?? '').replace(/\D/g, '');
}

function isTrue(value) {
  return ['si', 'sí', 'true', '1', 'x'].includes(normalize(value));
}

async function getSpreadsheetMetadata(spreadsheetId) {
  return getClient().spreadsheets.get({ spreadsheetId, fields: 'sheets.properties' });
}

async function ensureSheet(spreadsheetId, title, headers) {
  const metadata = await getSpreadsheetMetadata(spreadsheetId);
  const exists = metadata.data.sheets?.some((sheet) => sheet.properties?.title === title);
  if (!exists) {
    await getClient().spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title } } }] },
    });
  }
  const range = `${quoteSheet(title)}!A1:${String.fromCharCode(64 + headers.length)}1`;
  const current = await getClient().spreadsheets.values.get({ spreadsheetId, range });
  if (!current.data.values?.[0]?.length) {
    await getClient().spreadsheets.values.update({
      spreadsheetId,
      range,
      valueInputOption: 'RAW',
      requestBody: { values: [headers] },
    });
  }
}

function parseSubjectRow(row = []) {
  if (row.length >= 8) {
    return {
      slug: normalize(row[0]),
      name: String(row[1] || '').trim(),
      spreadsheetId: String(row[2] || '').trim(),
      studentsSheet: String(row[3] || 'Alumnos').trim(),
      attendanceSheet: String(row[4] || 'Asistencia').trim(),
      tasksSheet: String(row[5] || 'Trabajos').trim(),
      submissionsSheet: String(row[6] || 'Entregas').trim(),
      active: isTrue(row[7]),
    };
  }
  return {
    slug: normalize(row[0]),
    name: String(row[1] || '').trim(),
    spreadsheetId: String(row[2] || '').trim(),
    studentsSheet: String(row[3] || 'Alumnos').trim(),
    attendanceSheet: String(row[4] || 'Asistencia').trim(),
    tasksSheet: 'Trabajos',
    submissionsSheet: 'Entregas',
    active: isTrue(row[5]),
  };
}

async function listSubjects({ includeInactive = false } = {}) {
  const spreadsheetId = configSpreadsheetId();
  await ensureSheet(spreadsheetId, CONFIG_SHEET, CONFIG_HEADERS);
  const response = await getClient().spreadsheets.values.get({
    spreadsheetId,
    range: `${quoteSheet(CONFIG_SHEET)}!A2:H`,
  });
  return (response.data.values || [])
    .filter((row) => row.some(Boolean))
    .map(parseSubjectRow)
    .filter((subject) => includeInactive || subject.active);
}

async function findSubject(slug) {
  const normalizedSlug = normalize(slug);
  return (await listSubjects()).find((subject) => subject.slug === normalizedSlug) || null;
}

async function saveSubjects(subjects) {
  const spreadsheetId = configSpreadsheetId();
  await ensureSheet(spreadsheetId, CONFIG_SHEET, CONFIG_HEADERS);
  const values = subjects.map((subject) => [
    subject.slug,
    subject.name,
    subject.spreadsheetId,
    subject.studentsSheet || 'Alumnos',
    subject.attendanceSheet || 'Asistencia',
    subject.tasksSheet || 'Trabajos',
    subject.submissionsSheet || 'Entregas',
    subject.active ? 'SI' : 'NO',
  ]);
  await getClient().spreadsheets.values.clear({
    spreadsheetId,
    range: `${quoteSheet(CONFIG_SHEET)}!A2:H`,
  });
  if (values.length) {
    await getClient().spreadsheets.values.update({
      spreadsheetId,
      range: `${quoteSheet(CONFIG_SHEET)}!A2:H${values.length + 1}`,
      valueInputOption: 'RAW',
      requestBody: { values },
    });
  }
}

function findColumn(headers, candidates) {
  const normalizedHeaders = headers.map(normalize);
  return candidates.map(normalize).map((candidate) => normalizedHeaders.indexOf(candidate)).find((index) => index >= 0) ?? -1;
}

function normalizeModality(value) {
  const normalized = normalize(value);
  if (normalized.startsWith('grup')) return 'Grupal';
  if (normalized.startsWith('indiv')) return 'Individual';
  return null;
}

async function findStudent(subject, dni) {
  const response = await getClient().spreadsheets.values.get({
    spreadsheetId: subject.spreadsheetId,
    range: `${quoteSheet(subject.studentsSheet)}!A:Z`,
  });
  const [headers = [], ...rows] = response.data.values || [];
  const dniIndex = findColumn(headers, ['dni', 'documento', 'nro documento', 'numero documento']);
  if (dniIndex < 0) throw new Error(`La solapa ${subject.studentsSheet} no tiene una columna DNI.`);
  const nameIndex = findColumn(headers, ['nombre completo', 'alumno', 'estudiante']);
  const firstNameIndex = findColumn(headers, ['nombre', 'nombres']);
  const lastNameIndex = findColumn(headers, ['apellido', 'apellidos']);
  const row = rows.find((candidate) => normalizeDni(candidate[dniIndex]) === normalizeDni(dni));
  if (!row) return null;
  const fullName = nameIndex >= 0
    ? row[nameIndex]
    : [row[firstNameIndex], row[lastNameIndex]].filter(Boolean).join(' ');
  return { dni: normalizeDni(row[dniIndex]), name: String(fullName || 'Alumno/a').trim() };
}

function localDateParts(date = new Date()) {
  const timeZone = process.env.APP_TIMEZONE || 'America/Argentina/Buenos_Aires';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

async function recordAttendance(subject, student) {
  await ensureSheet(subject.spreadsheetId, subject.attendanceSheet, ATTENDANCE_HEADERS);
  const date = localDateParts();
  const existing = await getClient().spreadsheets.values.get({
    spreadsheetId: subject.spreadsheetId,
    range: `${quoteSheet(subject.attendanceSheet)}!B2:C`,
  });
  const duplicate = (existing.data.values || []).some(
    (row) => row[0] === date && normalizeDni(row[1]) === student.dni,
  );
  if (duplicate) return { duplicate: true, date };
  await getClient().spreadsheets.values.append({
    spreadsheetId: subject.spreadsheetId,
    range: `${quoteSheet(subject.attendanceSheet)}!A:F`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [[new Date().toISOString(), date, student.dni, student.name, subject.name, subject.slug]],
    },
  });
  return { duplicate: false, date };
}

async function listTasks(subject) {
  const tasksSheet = subject.tasksSheet || 'Trabajos';
  await ensureSheet(subject.spreadsheetId, tasksSheet, TASK_HEADERS);
  const response = await getClient().spreadsheets.values.get({
    spreadsheetId: subject.spreadsheetId,
    range: `${quoteSheet(tasksSheet)}!A1:Z`,
  });
  const [headers = [], ...rows] = response.data.values || [];
  const codeIndex = findColumn(headers, ['codigo', 'código', 'trabajo', 'trabajo semanal']);
  const titleIndex = findColumn(headers, ['titulo', 'título', 'descripcion', 'descripción']);
  const modalityIndex = findColumn(headers, ['modalidad', 'tipo', 'caracter']);
  const activeIndex = findColumn(headers, ['activa', 'activo', 'habilitada', 'habilitado']);
  if (codeIndex < 0 || modalityIndex < 0) {
    throw new Error(`La solapa ${tasksSheet} debe tener las columnas codigo y modalidad.`);
  }
  return rows
    .filter((row) => row.some(Boolean))
    .map((row) => ({
      code: String(row[codeIndex] || '').trim().toUpperCase(),
      title: String(titleIndex >= 0 ? row[titleIndex] || '' : '').trim(),
      modality: normalizeModality(row[modalityIndex]),
      active: activeIndex < 0 || isTrue(row[activeIndex]),
    }))
    .filter((task) => task.code && task.modality && task.active);
}

async function recordSubmission(subject, student, task, submission) {
  const submissionsSheet = subject.submissionsSheet || 'Entregas';
  await ensureSheet(subject.spreadsheetId, submissionsSheet, SUBMISSION_HEADERS);
  const date = localDateParts();
  await getClient().spreadsheets.values.append({
    spreadsheetId: subject.spreadsheetId,
    range: `${quoteSheet(submissionsSheet)}!A:P`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [[
        submission.id,
        new Date().toISOString(),
        date,
        student.dni,
        student.name,
        task.code,
        task.title,
        task.modality,
        submission.evidenceType,
        submission.primaryUrl,
        submission.additionalUrl,
        submission.comment,
        'SI',
        AUTHORSHIP_STATEMENT,
        subject.name,
        subject.slug,
      ]],
    },
  });
  return { id: submission.id, date };
}

function resetClientForTests() {
  sheetsClient = undefined;
}

module.exports = {
  AUTHORSHIP_STATEMENT,
  findStudent,
  findSubject,
  listSubjects,
  listTasks,
  localDateParts,
  normalizeDni,
  parseSubjectRow,
  recordAttendance,
  recordSubmission,
  resetClientForTests,
  saveSubjects,
};
