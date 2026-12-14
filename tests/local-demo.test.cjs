const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { test } = require('node:test');

test('submission clearly reports that the example is local', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /not sent to any authority/);
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const element = () => ({ value: '', innerHTML: '', textContent: '', children: [],
    appendChild(x) { this.children.push(x); }, addEventListener(type, fn) { this[type] = fn; },
    classList: { add() {}, remove() {} },
  });
  const document = { createElement: element, querySelectorAll() { return []; },
    getElementById(id) { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); } };
  document.getElementById('descInput').value = 'Smell of gas';
  document.getElementById('photoNote').value = 'leak in water main';
  runInNewContext(script, { document, setTimeout: fn => fn(), alert() {} });
  document.getElementById('reportForm').submit({ preventDefault() {} });
  assert.match(document.getElementById('aiText').textContent, /category is Water/);
  assert.match(document.getElementById('aiExplanation').textContent, /Category keywords: water, leak\./);
  assert.match(document.getElementById('aiExplanation').textContent, /No priority keywords matched/);
  assert.match(document.getElementById('aiText').textContent, /has not been sent to a department/);
  assert.match(document.getElementById('aiText').textContent, /disappear when the page reloads/);
});

test('clearing local reports restores samples and discards the last result', () => {
  const html = readFileSync('index.html', 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const element = () => ({ value: '', innerHTML: '', textContent: '',
    appendChild() {}, addEventListener(type, fn) { this[type] = fn; },
    classList: { add() {} },
  });
  const document = { createElement: element, querySelectorAll() { return []; },
    getElementById(id) { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); } };
  const el = document.getElementById;
  runInNewContext(script, { document, window: { confirm: () => true } });
  const samples = el('statTotal').textContent;
  assert.equal(el('resetQueue').disabled, true);
  el('descInput').value = 'Water pipe is leaking';
  el('reportForm').submit({ preventDefault() {} });
  assert.equal(el('statTotal').textContent, samples + 1);
  assert.equal(el('resetQueue').disabled, false);
  el('resetQueue').click();
  assert.equal(el('statTotal').textContent, samples);
  assert.equal(el('resetQueue').disabled, true);
  assert.equal(el('aiBadges').innerHTML, '');
  assert.equal(el('aiExplanation').textContent, '');
  assert.match(el('aiText').textContent, /Sample reports remain/);
});

test('oversized report text is rejected without adding to the queue', () => {
  const script = readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const element = () => ({ value: '', innerHTML: '', textContent: '',
    appendChild() {}, addEventListener(type, fn) { this[type] = fn; },
    classList: { add() {} },
  });
  const document = { createElement: element, querySelectorAll() { return []; },
    getElementById(id) { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); } };
  const el = document.getElementById;
  runInNewContext(script, { document, window: { confirm: () => true } });
  const samples = el('statTotal').textContent;
  el('descInput').value = 'Water leak';
  el('photoNote').value = 'x'.repeat(281);
  el('reportForm').submit({ preventDefault() {} });
  assert.equal(el('statTotal').textContent, samples);
  assert.match(el('description-error').textContent, /Photo note must be 280 characters/);
});

test('each field links to the announced validation error', () => {
  const html = readFileSync('index.html', 'utf8');
  for (const name of ['descInput', 'locInput', 'photoNote']) {
    const tag = html.match(new RegExp('<(?:input|textarea) [^>]*id="' + name + '"[^>]*>'))?.[0];
    assert.match(tag, /aria-describedby="description-error"/);
  }
});

test('editing the form clears an obsolete validation error', () => {
  const script = readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id, { value: '', focus() {},
      addEventListener(name, fn) { this[name] = fn; }, appendChild() {},
      classList: {add() {}},
    });
    return elements.get(id);
  };
  runInNewContext(script, { document: {getElementById: el, querySelectorAll: () => [], createElement: () => ({})} });
  el('reportForm').submit({preventDefault() {}});
  assert.match(el('description-error').textContent, /describe the issue/);
  el('descInput').value = 'Water pipe leak';
  el('reportForm').input();
  assert.equal(el('description-error').textContent, '');
});
