const EVIDENCE_TYPES = new Set(['repositorio', 'despliegue', 'documento', 'video']);

function isHttpUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function isEvidenceType(value) {
  return EVIDENCE_TYPES.has(String(value || '').toLowerCase());
}

module.exports = { isEvidenceType, isHttpUrl };
