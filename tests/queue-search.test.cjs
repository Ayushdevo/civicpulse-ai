const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { test } = require('node:test');

function fixture(confirm = () => true) {
  const script = readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const newNode = () => ({
    value: '', textContent: '', children: [],
    set innerHTML(value) { this.html = value; if (!value) this.children = []; },
    get innerHTML() { return this.html; },
    appendChild(child) { this.children.push(child); },
    addEventListener(type, handler) { this[type] = handler; },
    classList: {add() {}, toggle() {}},
  });
  const el = id => {
    if (!elements.has(id)) elements.set(id, newNode());
    return elements.get(id);
  };
  const serialize = runInNewContext(script + "\nexportLocalReports", {document: {getElementById: el, createElement: newNode, querySelectorAll: () => []}, window: { confirm }});
  el.serialize = serialize;
  return el;
}

test('queue search combines case-insensitive terms from description and location', () => {
  const el = fixture();
  el('queueSearch').input({target: {value: 'SCHOOL sector'}});
  assert.equal(el('queueCount').textContent, '1 of 4 reports shown');
  assert.match(el('issueList').children[0].innerHTML, /pothole/);
  el('queueSearch').input({target: {value: 'unobtainium'}});
  assert.equal(el('queueCount').textContent, '0 of 4 reports shown');
  assert.match(el('issueList').children[0].textContent, /No reports match/);
});

test('new submissions reset queue search so the report stays visible', () => {
  const el = fixture();
  const search = el('queueSearch');
  search.value = 'unobtainium';
  search.input({target: search});
  el('descInput').value = 'Streetlight not working near Cedar Terrace';
  el('reportForm').submit({preventDefault() {}});
  assert.equal(search.value, '');
  assert.equal(el('queueCount').textContent, '5 of 5 reports shown');
  assert.ok(el('issueList').children.some(node => /Cedar Terrace/.test(node.innerHTML)));
});


test('the high-priority toggle combines with text search and category', () => {
  const el = fixture();
  el('queueHighOnly').change({target: {checked: true}});
  assert.equal(el('queueCount').textContent, '2 of 4 reports shown');
  el('filters').click({target: {tagName: 'BUTTON', dataset: {f: 'Road'}}});
  assert.equal(el('queueCount').textContent, '1 of 4 reports shown');
  el('queueSearch').input({target: {value: 'market'}});
  assert.equal(el('queueCount').textContent, '0 of 4 reports shown');
});


test('reset filters restores the full queue without deleting local reports', () => {
  const el = fixture();
  el('descInput').value = 'New pothole';
  el('reportForm').submit({preventDefault() {}});
  el('queueHighOnly').change({target: {checked: true}});
  el('queueSearch').input({target: {value: 'unobtainium'}});
  assert.equal(el('resetQueueFilters').disabled, false);
  el('resetQueueFilters').click();
  assert.equal(el('queueCount').textContent, '5 of 5 reports shown');
  assert.equal(el('resetQueueFilters').disabled, true);
  assert.equal(el('resetQueue').disabled, false);
});


test('photo notes are searchable with canonical Unicode equivalents', () => {
  const el = fixture();
  el('descInput').value = 'Broken paving by the park';
  el('photoNote').value = 'Near Café sign';
  el('reportForm').submit({preventDefault() {}});
  el('queueSearch').input({target: {value: 'Cafe\u0301 park'}});
  assert.equal(el('queueCount').textContent, '1 of 5 reports shown');
  assert.match(el('issueList').children[0].innerHTML, /Café sign/);
});


test('my reports filter keeps examples separate and resets with the queue', () => {
  const el = fixture();
  el('descInput').value = 'Local water leak';
  el('reportForm').submit({preventDefault() {}});
  const local = el('queueLocalOnly');
  local.checked = true;
  local.change({target: local});
  assert.equal(el('queueCount').textContent, '1 of 5 reports shown');
  assert.match(el('issueList').children[0].innerHTML, /Local water leak/);
  el('resetQueue').click();
  assert.equal(local.checked, false);
  assert.equal(el('queueCount').textContent, '4 of 4 reports shown');
});

test('newest sorting brings recent low-priority reports above sample hazards', () => {
  const el = fixture();
  el('descInput').value = 'New sidewalk sign';
  el('reportForm').submit({preventDefault() {}});
  assert.doesNotMatch(el('issueList').children[0].innerHTML, /New sidewalk sign/);
  el('queueSort').change({target: {value: 'recent'}});
  assert.match(el('issueList').children[0].innerHTML, /New sidewalk sign/);
  el('resetQueueFilters').click();
  assert.equal(el('queueSort').value, 'priority');
});

test('removing one local report preserves the others and the sample queue', () => {
  const el = fixture();
  for (const text of ['First sidewalk sign', 'Second sidewalk sign']) {
    el('descInput').value = text;
    el('reportForm').submit({preventDefault() {}});
  }
  const localReport = el('issueList').children.find(node => /Second sidewalk/.test(node.innerHTML));
  localReport.children[0].click();
  assert.equal(el('queueCount').textContent, '5 of 5 reports shown');
  assert.match(el('aiText').textContent, /was removed/);
  assert.ok(el('issueList').children.some(node => /First sidewalk/.test(node.innerHTML)));
});

test('local export excludes sample rows and retains the original report fields', () => {
  const el = fixture();
  assert.equal(el('exportQueue').disabled, true);
  el('descInput').value = 'Water pipe leak';
  el('locInput').value = 'Station';
  el('photoNote').value = 'Near sign';
  el('reportForm').submit({preventDefault() {}});
  assert.equal(el('exportQueue').disabled, false);
  assert.deepEqual(JSON.parse(el.serialize()), [{
    description: 'Water pipe leak', location: 'Station', photo_note: 'Near sign',
    category: 'Water', priority: 'low',
  }]);
});

test('cancelling bulk clear preserves reports, filters and the last analysis', () => {
  const questions = [];
  const el = fixture(text => { questions.push(text); return false; });
  el('resetQueue').click();
  assert.deepEqual(questions, []);
  for (const text of ['Water leak near Chetak Road', 'Broken streetlamp']) {
    el('descInput').value = text;
    el('reportForm').submit({preventDefault() {}});
  }
  const search = el('queueSearch');
  search.value = 'Chetak';
  search.input({target: search});
  const ack = el('aiText').textContent;
  el('resetQueue').click();
  assert.equal(questions.length, 1);
  assert.match(questions[0], /Clear 2 local reports/);
  assert.match(questions[0], /Download/);
  assert.equal(el('queueCount').textContent, '1 of 6 reports shown');
  assert.equal(search.value, 'Chetak');
  assert.equal(el('aiText').textContent, ack);
  assert.equal(JSON.parse(el.serialize()).length, 2);
});
