const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean)[0] || '');
const form = document.querySelector('#submission-form');
const title = document.querySelector('#title');
const intro = document.querySelector('#intro');
const message = document.querySelector('#message');
const taskSelect = document.querySelector('#taskCode');
const taskMeta = document.querySelector('#task-meta');
const authorshipText = document.querySelector('#authorship-text');
const button = form.querySelector('button');
let tasks = [];

document.querySelector('#back-link').href = `/${encodeURIComponent(slug)}`;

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

function updateTaskMeta() {
  const task = tasks.find((candidate) => candidate.code === taskSelect.value);
  taskMeta.textContent = task ? `${task.modality}${task.title ? ` · ${task.title}` : ''}` : '';
}

async function loadTasks() {
  try {
    const data = await request(`/api/materias/${encodeURIComponent(slug)}/trabajos`);
    tasks = data.tasks;
    title.textContent = data.subject.name;
    document.title = `${data.subject.name} · Entrega`;
    authorshipText.textContent = data.authorshipStatement;
    tasks.forEach((task) => {
      const option = document.createElement('option');
      option.value = task.code;
      option.textContent = task.title ? `${task.code} — ${task.title}` : task.code;
      taskSelect.append(option);
    });
    form.classList.remove('hidden');
    if (!tasks.length) {
      taskSelect.disabled = true;
      button.disabled = true;
      showMessage('Todavía no hay trabajos habilitados para entregar.', 'error');
    }
  } catch (error) {
    title.textContent = 'Entregas no disponibles';
    intro.textContent = 'Revisá el enlace o consultá con el docente.';
    showMessage(error.message, 'error');
  }
}

taskSelect.addEventListener('change', updateTaskMeta);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.className = 'message';
  const values = new FormData(form);
  const payload = {
    dni: values.get('dni'),
    taskCode: values.get('taskCode'),
    evidenceType: values.get('evidenceType'),
    primaryUrl: values.get('primaryUrl'),
    additionalUrl: values.get('additionalUrl'),
    comment: values.get('comment'),
    authorshipAccepted: values.get('authorshipAccepted') === 'on',
  };
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span>Enviando…';
  try {
    const result = await request(`/api/materias/${encodeURIComponent(slug)}/entregas`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    showMessage(`¡Listo, ${result.student.name}! La entrega de ${result.task.code} quedó registrada. Guardá este código: ${result.submission.id}`, 'success');
    form.reset();
    updateTaskMeta();
  } catch (error) {
    showMessage(error.message, 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Enviar trabajo';
  }
});

loadTasks();
