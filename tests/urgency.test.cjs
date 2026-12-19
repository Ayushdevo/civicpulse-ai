const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { test } = require('node:test');
const script = readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)const issues =/)[1];
const classify = runInNewContext(`${script}\nclassify`);

test('urgency words are not matched inside unrelated words', () => {
  for (const report of ['A bonfire decoration', 'Hospitality information', 'A fireproof box']) {
    assert.equal(classify(report).urgency, 'low');
  }
});

test('explicit hazards, related word forms and medium signals remain recognized', () => {
  for (const report of ['fire on the road', 'an injured person', 'dangerous structure', 'a gas leak near schools']) {
    assert.equal(classify(report).urgency, 'high');
  }
  assert.equal(classify('broken lights').urgency, 'medium');
  assert.equal(classify('exposed\nwire near the park').urgency, 'high');
  assert.equal(classify('gas-leak near the station').category, 'Safety');
});

test('inflected flooding and overflow reports retain their intended priority', () => {
  for (const report of ['the lane is flooding', 'the lane flooded overnight']) {
    assert.equal(classify(report).urgency, 'high');
    assert.equal(classify(report).category, 'Water');
  }
  for (const report of ['the bin is overflowing', 'the bin overflowed yesterday']) {
    assert.equal(classify(report).urgency, 'medium');
    assert.equal(classify(report).category, 'Sanitation');
  }
  assert.equal(classify('a floodlight needs repair').urgency, 'low');
});

test('typographic dashes preserve multiword hazard matches', () => {
  assert.equal(classify('A gas–leak was reported').urgency, 'high');
  assert.equal(classify('A gas–leak was reported').category, 'Safety');
});


test('hazard terms inside other Unicode words are not standalone matches', () => {
  for (const report of ['éfire', 'fireé', 'fire\u0301', 'éaccident']) {
    assert.equal(classify(report).urgency, 'low');
  }
  for (const report of ['fire! urgently', 'gas—leak', '火, fire']) {
    assert.equal(classify(report).urgency, 'high');
  }
});
