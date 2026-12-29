const { test } = require('node:test');
const assert = require('node:assert/strict');
const { layout } = require('../dist');

const node = (style, ...children) => ({ style, children });
const rect = ({ x, y, width, height }) => [x, y, width, height];
const rects = (root, w = 200, h = 100) => layout(root, w, h).children.map(rect);

test('viewport is fixed, descendants use local coordinates and default to column stretch', () => {
  const item = node({ height: 20 });
  const card = node({ padding: 5, gap: 3, margin: 4 }, item, item);
  const tree = layout(node({ width: 5, padding: 10 }, card), 200, 160);
  assert.deepEqual(rect(tree), [0, 0, 200, 160]);
  assert.deepEqual(rect(tree.children[0]), [14, 14, 172, 53]);
  assert.deepEqual(tree.children[0].children.map(rect), [
    [5, 5, 162, 20],
    [5, 28, 162, 20],
  ]);
  assert.notEqual(tree.children[0].children[0], tree.children[0].children[1]);
});

test('distributes remaining space after padding, margins, fixed widths and gaps', () => {
  const tree = node(
    { flexDirection: 'row', padding: 10, gap: 5 },
    node({ width: 30, marginRight: 5 }),
    node({ flexGrow: 1, flexBasis: 15 }),
    node({ flexGrow: 2, flexBasis: 0 })
  );
  assert.deepEqual(rects(tree), [
    [10, 10, 30, 80],
    [50, 10, 55, 80],
    [110, 10, 80, 80],
  ]);
});

test('redistributes grow and shrink after one or more siblings reach their limits', () => {
  const row = { flexDirection: 'row' };
  const grow = node(
    row,
    node({ maxWidth: 20, flexGrow: 1 }),
    node({ maxWidth: 75, flexGrow: 1 }),
    node({ flexGrow: 1 })
  );
  assert.deepEqual(
    rects(grow).map((r) => r[2]),
    [20, 75, 105]
  );
  const shrink = node(
    row,
    node({ width: 100, minWidth: 90 }),
    node({ width: 150 }),
    node({ width: 50, flexShrink: 0 })
  );
  assert.deepEqual(
    rects(shrink).map((r) => r[2]),
    [90, 60, 50]
  );
  const ratio = node(row, node({ width: 100 }), node({ width: 200, flexShrink: 2 }));
  assert.deepEqual(
    rects(ratio).map((r) => r[2]),
    [80, 120]
  );
});

test('justification adds free space to the gap, including fractional pixels', () => {
  for (const [justifyContent, expected] of [
    ['flex-start', [0, 40]],
    ['center', [60, 100]],
    ['end', [120, 160]],
    ['space-between', [0, 160]],
    ['space-around', [30, 130]],
    ['space-evenly', [40, 120]],
  ]) {
    const tree = node(
      { flexDirection: 'row', justifyContent, gap: 10 },
      node({ width: 30 }),
      node({ width: 40 })
    );
    assert.deepEqual(
      rects(tree).map((r) => r[0]),
      expected,
      justifyContent
    );
  }
  assert.deepEqual(rects(node({ justifyContent: 'space-around' }, node({ height: 21 }))), [
    [0, 39.5, 200, 21],
  ]);
});

test('cross-axis alignment honors margins, alignSelf and explicit sizes', () => {
  const row = node(
    { flexDirection: 'row', alignItems: 'center' },
    node({ width: 25, height: 10, marginTop: 6 }),
    node({ width: 25, height: 10, marginBottom: 5, alignSelf: 'flex-end' }),
    node({ width: 25, marginTop: 3, alignSelf: 'stretch' })
  );
  assert.deepEqual(rects(row), [
    [0, 48, 25, 10],
    [25, 85, 25, 10],
    [50, 3, 25, 97],
  ]);
});

test('percentages use the content box, relative offsets keep the original track', () => {
  const tree = node(
    { padding: 10, paddingLeft: 30 },
    node({ width: '50%', height: '25%', left: '10%', bottom: 5 }),
    node({ width: '100%', height: '50%', maxWidth: '75%' })
  );
  assert.deepEqual(rects(tree), [
    [46, 5, 80, 20],
    [30, 30, 120, 40],
  ]);
});

test('absolute items overlay the flow, preserve order and follow opposing edges', () => {
  const root = node(
    { padding: 10, gap: 10 },
    node({ height: 20 }),
    node({ position: 'absolute', left: 10, right: 20, top: 0, bottom: '25%', margin: 5 }),
    node({ height: 20 }),
    node({ position: 'absolute', right: 5, bottom: 10, width: 12, height: 12 })
  );
  assert.deepEqual(rects(root), [
    [10, 10, 180, 20],
    [25, 15, 140, 50],
    [10, 40, 180, 20],
    [173, 68, 12, 12],
  ]);
  const parent = node({ padding: 5 }, root.children[1]);
  assert.equal(rects(node({}, parent))[0][3], 10);
});

test('remeasures text height at the final flex width before sizing a nested row', () => {
  const seen = [];
  const text = {
    style: { padding: 5 },
    measure: (w) => {
      seen.push(w);
      return { width: Math.min(w, 160), height: Math.ceil(160 / w) * 20 };
    },
  };
  const group = node({ flexDirection: 'row', gap: 10 }, text, node({ width: 100, flexShrink: 0 }));
  const tree = node({ gap: 5 }, group, node({ height: 10 }));
  const result = layout(tree, 200, 300);
  assert.deepEqual(rect(result.children[0]), [0, 0, 200, 50]);
  assert.deepEqual(result.children[0].children.map(rect), [
    [0, 0, 90, 50],
    [100, 0, 100, 50],
  ]);
  assert.deepEqual(seen, [190, 80]);
  assert.equal(result.children[1].y, 55);
  assert.equal(layout(tree, 300, 300).children[1].y, 35);
});

test('a stretched leaf is measured once and a fully sized leaf needs no measurement', () => {
  let calls = 0;
  const leaf = {
    measure: (w) => {
      calls++;
      return { width: w, height: 16 };
    },
  };
  assert.deepEqual(rects(node({ padding: 6 }, leaf, { ...leaf, style: { width: 40, height: 20 } })), [
    [6, 6, 188, 16],
    [6, 22, 40, 20],
  ]);
  assert.equal(calls, 1);
});

test('intrinsic row width includes child margins and padding', () => {
  const card = node(
    { flexDirection: 'row', alignSelf: 'center', padding: 2, gap: 3 },
    node({ width: 30, height: 20 }),
    node({ width: 15, height: 30, margin: 2 })
  );
  assert.deepEqual(rects(node({}, card)), [[72, 0, 56, 38]]);
});

test('an over-constrained viewport keeps zero or positive sizes', () => {
  const empty = node({ padding: 10, gap: 10 }, node({ height: 10 }), node({ height: 20 }));
  assert.deepEqual(rects(empty, 0, 0), [
    [10, 10, 0, 0],
    [10, 20, 0, 0],
  ]);
  const overflow = node({ gap: 5 }, node({ height: 70, minHeight: 60 }), node({ height: 70, minHeight: 60 }));
  assert.deepEqual(rects(overflow), [
    [0, 0, 200, 60],
    [0, 65, 200, 60],
  ]);
});

test('pure layout accepts frozen input, rejects circular trees and invalid sizes', () => {
  const leaf = Object.freeze({ style: Object.freeze({ width: 20, height: 30 }) });
  const root = Object.freeze({ children: Object.freeze([leaf]) });
  assert.deepEqual(rects(root), [[0, 0, 20, 30]]);
  assert.throws(() => layout(root, Infinity, 20), RangeError);
  assert.throws(() => rects(node({}, node({ width: 'invalid' }))), RangeError);
  assert.throws(() => rects(node({}, { measure: () => ({ width: 5, height: NaN }) })), RangeError);
  const cycle = node({});
  cycle.children.push(cycle);
  assert.throws(() => layout(cycle, 20, 20), /Circular/);
});
