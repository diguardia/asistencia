const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean)[0] || '');
const form = document.querySelector('#attendance-form');
const title = document.querySelector('#title');
const intro = document.querySelector('#intro');
const message = document.querySelector('#message');
const button = form.querySelector('button');
const tasksLink = document.querySelector('#tasks-link');

function showMessage(text, type) {
  message.textContent = text;
  message.className = `message visible ${type}`;
}

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
}

async function loadSubject() {
  try {
    const subject = await request(`/api/materias/${encodeURIComponent(slug)}`);
    title.textContent = subject.name;
    document.title = `${subject.name} · Asistencia`;
    form.classList.remove('hidden');
    tasksLink.href = `/${encodeURIComponent(slug)}/tareas`;
    tasksLink.classList.remove('hidden');
  } catch (error) {
    title.textContent = 'Enlace no disponible';
    intro.textContent = 'Revisá el enlace o consultá con el docente.';
    showMessage(error.message, 'error');
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.className = 'message';
  const dni = new FormData(form).get('dni');
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span>Verificando…';
  try {
    const result = await request(`/api/materias/${encodeURIComponent(slug)}/asistencia`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dni }),
    });
    const text = result.duplicate
      ? `Hola, ${result.student.name}. Tu asistencia de hoy ya estaba registrada.`
      : `¡Listo, ${result.student.name}! Tu asistencia quedó registrada.`;
    showMessage(text, 'success');
    form.reset();
  } catch (error) {
    showMessage(error.message, 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Registrar asistencia';
  }
});

loadSubject();
