const login = document.querySelector('#login');
const panel = document.querySelector('#panel');
const loginForm = document.querySelector('#login-form');
const loginMessage = document.querySelector('#login-message');
const panelMessage = document.querySelector('#panel-message');
const subjectsContainer = document.querySelector('#subjects');
const template = document.querySelector('#subject-template');
const logoutButton = document.querySelector('#logout');

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
}

function showMessage(element, text, type) {
  element.textContent = text;
  element.className = `message visible ${type}`;
}

function addSubject(subject = {}) {
  const card = template.content.firstElementChild.cloneNode(true);
  for (const input of card.querySelectorAll('[data-field]')) {
    const field = input.dataset.field;
    if (input.type === 'checkbox') input.checked = subject[field] ?? true;
    else if (subject[field] !== undefined) input.value = subject[field];
  }
  const slugInput = card.querySelector('[data-field="slug"]');
  const link = card.querySelector('[data-link]');
  const updateLink = () => { link.textContent = slugInput.value ? `${location.origin}/${slugInput.value.toLowerCase()}` : 'Completá una sigla.'; };
  slugInput.addEventListener('input', updateLink);
  card.querySelector('[data-remove]').addEventListener('click', () => card.remove());
  updateLink();
  subjectsContainer.append(card);
}

function collectSubjects() {
  return [...subjectsContainer.querySelectorAll('.subject-card')].map((card) => {
    const result = {};
    for (const input of card.querySelectorAll('[data-field]')) {
      result[input.dataset.field] = input.type === 'checkbox' ? input.checked : input.value.trim();
    }
    return result;
  });
}

async function loadPanel() {
  const data = await request('/api/docentes/materias');
  subjectsContainer.innerHTML = '';
  data.subjects.forEach(addSubject);
  if (!data.subjects.length) subjectsContainer.innerHTML = '<div class="empty">Todavía no hay materias. Agregá la primera para comenzar.</div>';
  login.classList.add('hidden');
  panel.classList.remove('hidden');
  logoutButton.classList.remove('hidden');
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = loginForm.querySelector('button');
  button.disabled = true;
  try {
    await request('/api/docentes/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: new FormData(loginForm).get('password') }),
    });
    await loadPanel();
  } catch (error) { showMessage(loginMessage, error.message, 'error'); }
  finally { button.disabled = false; }
});

document.querySelector('#add').addEventListener('click', () => {
  subjectsContainer.querySelector('.empty')?.remove();
  addSubject();
  subjectsContainer.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

document.querySelector('#save').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  panelMessage.className = 'message';
  button.disabled = true;
  try {
    await request('/api/docentes/materias', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subjects: collectSubjects() }),
    });
    showMessage(panelMessage, 'Cambios guardados correctamente.', 'success');
  } catch (error) { showMessage(panelMessage, error.message, 'error'); }
  finally { button.disabled = false; }
});

logoutButton.addEventListener('click', async () => {
  await request('/api/docentes/logout', { method: 'POST' });
  location.reload();
});

(async () => {
  try {
    const session = await request('/api/docentes/sesion');
    if (session.authenticated) await loadPanel();
    else login.classList.remove('hidden');
  } catch (error) {
    login.classList.remove('hidden');
    showMessage(loginMessage, error.message, 'error');
  }
})();
