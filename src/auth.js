const crypto = require('node:crypto');

const COOKIE_NAME = 'asistencia_docente';
const MAX_AGE_SECONDS = 60 * 60 * 8;

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function secret() {
  return process.env.SESSION_SECRET || '';
}

function createToken() {
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS;
  const payload = `docente.${expires}`;
  const signature = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function isValidToken(token) {
  if (!token || !secret()) return false;
  const [role, expires, signature] = String(token).split('.');
  if (role !== 'docente' || !expires || !signature || Number(expires) < Date.now() / 1000) return false;
  const payload = `${role}.${expires}`;
  const expected = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return safeEqual(signature, expected);
}

function requireTeacher(req, res, next) {
  if (!isValidToken(req.cookies?.[COOKIE_NAME])) {
    return res.status(401).json({ error: 'La sesión venció. Volvé a ingresar.' });
  }
  next();
}

function passwordMatches(password) {
  const configured = process.env.TEACHER_PASSWORD || '';
  return Boolean(configured) && safeEqual(password, configured);
}

function setSessionCookie(res) {
  res.cookie(COOKIE_NAME, createToken(), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: MAX_AGE_SECONDS * 1000,
    path: '/',
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

module.exports = {
  COOKIE_NAME,
  clearSessionCookie,
  isValidToken,
  passwordMatches,
  requireTeacher,
  setSessionCookie,
};
