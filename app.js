const key = 'werkstatt-log.v1';
const $ = selector => document.querySelector(selector);
const dialog = $('#dialog');
const form = $('#form');
let equipment = [];
let submitAction;

function localDate() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function due(asset) {
  return Boolean(asset.nextInspection && asset.nextInspection <= localDate());
}

function notice(text, target = '#notice') {
  $(target).textContent = text;
  $(target).hidden = !text;
}

try {
  const data = JSON.parse(localStorage.getItem(key) || '[]');
  if (!Array.isArray(data)) throw new TypeError('Invalid equipment list');
  equipment = data;
} catch {
  notice('Saved equipment could not be read.');
}

function save(next, errorTarget) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    notice('Could not save these changes in this browser.', errorTarget);
    return false;
  }
  equipment = next;
  notice('');
  render();
  return true;
}

function update(asset, changes) {
  return save(equipment.map(item => item.id === asset.id ? { ...item, ...changes } : item), '#form-error');
}

function renderNode(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action) {
  const node = renderNode('button', text);
  node.onclick = action;
  return node;
}

function openForm(title, definitions, action) {
  const fields = $('#fields');
  fields.replaceChildren();
  $('#form-title').textContent = title;
  notice('', '#form-error');
  for (const [name, label, type, value = ''] of definitions) {
    const field = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    if (type === 'textarea') field.rows = 4;
    else field.type = type;
    field.name = name;
    field.value = value;
    field.required = true;
    if (type !== 'date') field.maxLength = type === 'textarea' ? 1500 : 100;
    const wrapper = renderNode('label', label);
    wrapper.append(field);
    fields.append(wrapper);
  }
  submitAction = action;
  dialog.showModal();
}

function registration(asset) {
  openForm(asset ? 'Edit equipment' : 'Register equipment', [
    ['name', 'Equipment name', 'text', asset?.name],
    ['location', 'Workshop location', 'text', asset?.location],
    ['nextInspection', 'Next inspection date', 'date', asset?.nextInspection]
  ], values => {
    if (asset) return update(asset, values);
    const id = globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random();
    return save([...equipment, { id, ...values, fault: '', history: [] }], '#form-error');
  });
}

function serviceForm(asset, kind) {
  const inspection = kind === 'Log inspection';
  const report = kind === 'Report fault';
  const label = inspection ? 'Inspection findings' : report ? 'Fault description' : 'Repair performed';
  const fields = [['details', label, 'textarea']];
  if (inspection) fields.push(['nextInspection', 'Next inspection date', 'date', asset.nextInspection]);
  openForm(kind, fields, values => {
    const event = { kind, text: values.details, date: localDate() };
    const changes = { history: [event, ...asset.history] };
    if (inspection) changes.nextInspection = values.nextInspection;
    else changes.fault = report ? values.details : '';
    return update(asset, changes);
  });
}

function drawCard(asset) {
  const card = renderNode('article', '', 'card');
  const head = renderNode('div', '', 'card-head');
  const status = asset.fault ? 'Fault open' : due(asset) ? 'Inspection due' : 'No open fault';
  head.append(renderNode('h3', asset.name), renderNode('span', status, asset.fault || due(asset) ? 'pill alert' : 'pill'));
  card.append(head, renderNode('p', asset.location + ' · Next inspection ' + asset.nextInspection, 'meta'));
  if (asset.fault) card.append(renderNode('p', asset.fault));
  const actions = renderNode('div', '', 'card-actions');
  const faultAction = asset.fault ? 'Close repair' : 'Report fault';
  actions.append(button(faultAction, () => serviceForm(asset, faultAction)),
    button('Log inspection', () => serviceForm(asset, 'Log inspection')),
    button('Edit equipment', () => registration(asset)));
  card.append(actions);
  if (asset.history.length) {
    const details = document.createElement('details');
    details.append(renderNode('summary', 'Service history (' + asset.history.length + ')'));
    const history = document.createElement('ol');
    for (const event of asset.history) {
      history.append(renderNode('li', event.date + ' · ' + event.kind + ' · ' + event.text));
    }
    details.append(history);
    card.append(details);
  }
  return card;
}

function render() {
  $('#count').textContent = equipment.length;
  $('#due').textContent = equipment.filter(due).length;
  $('#faults').textContent = equipment.filter(asset => asset.fault).length;
  $('#demo').hidden = equipment.length > 0;
  const query = $('#search').value.trim().toLowerCase();
  const filter = $('#filter').value;
  const matching = equipment.filter(asset => {
    const searchText = (asset.name + ' ' + asset.location).toLowerCase();
    return searchText.includes(query) && (!filter || (filter === 'due' ? due(asset) : asset.fault));
  });
  const container = $('#equipment');
  container.replaceChildren(...matching.map(drawCard));
  if (!matching.length) {
    container.append(renderNode('p', equipment.length ? 'No equipment matches these filters.' : 'Register your first piece of equipment to get started.', 'empty'));
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const values = Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name, value.trim()]));
  if (Object.values(values).some(value => !value)) {
    notice('Fill in every field before saving.', '#form-error');
    return;
  }
  if (submitAction(values)) dialog.close();
});
$('#cancel').onclick = () => dialog.close();
$('#add').onclick = () => registration();
$('#search').oninput = render;
$('#filter').onchange = render;
$('#demo').onclick = () => {
  if (equipment.length) return;
  save([
    { id: 'demo-drill', name: 'Bench drill', location: 'Mechanical bay', nextInspection: localDate(), fault: '', history: [] },
    { id: 'demo-meter', name: 'Digital multimeter', location: 'Electrical bench', nextInspection: localDate(), fault: '', history: [] }
  ]);
};
render();
