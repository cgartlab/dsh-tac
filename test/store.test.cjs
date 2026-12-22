/**
 * Unit tests for the plugin's observable store.
 *
 * The store sits under every piece of UI, so a subscriber that throws has two possible wrong
 * behaviours: the whole emit stops (later components never update) or the exception vanishes
 * (the component renders stale state and the log explains nothing). The store has to do neither —
 * skip the broken subscriber, keep going, and leave a line in the log.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');

const built = esbuild.buildSync({
  entryPoints: [path.join(root, 'src/core/store.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  write: false,
  logLevel: 'silent'
});
const module_ = { exports: {} };
new Function('module', 'exports', 'require', built.outputFiles[0].text)(module_, module_.exports, require);
const { createUiStore } = module_.exports;

/** Capture everything written to console.warn, so the assertion does not depend on log internals. */
function withWarnCapture(run) {
  const lines = [];
  const original = console.warn;
  console.warn = (...args) => {
    lines.push(args.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' '));
  };
  try {
    run();
  } finally {
    console.warn = original;
  }
  return lines;
}

test('a throwing subscriber does not stop the ones after it', () => {
  const store = createUiStore({ count: 0 });
  const seen = [];
  store.subscribe(() => {
    throw new Error('boom');
  });
  store.subscribe(() => {
    seen.push(store.getSnapshot().count);
  });
  withWarnCapture(() => store.set({ count: 1 }));
  assert.deepEqual(seen, [1], 'the healthy subscriber still saw the new value');
});

test('a throwing subscriber leaves a line in the log instead of vanishing', () => {
  const store = createUiStore({ count: 0 });
  store.subscribe(() => {
    throw new Error('listener exploded');
  });
  const lines = withWarnCapture(() => store.set({ count: 1 }));
  const joined = lines.join('\n');
  assert.match(joined, /\[store\]/, 'the log names the store scope');
  assert.match(joined, /listener exploded/, 'the original message is kept for whoever reads the log');
});

test('set replaces the snapshot and toggle flips one key', () => {
  const store = createUiStore({ open: false, mode: 'narrow' });
  store.set({ mode: 'full' });
  assert.equal(store.getSnapshot().mode, 'full');
  assert.equal(store.getSnapshot().open, false, 'set is a shallow patch');
  store.toggle('open');
  assert.equal(store.getSnapshot().open, true);
  store.toggle('open');
  assert.equal(store.getSnapshot().open, false);
});

test('unsubscribing stops the callback', () => {
  const store = createUiStore({ count: 0 });
  let calls = 0;
  const off = store.subscribe(() => {
    calls += 1;
  });
  store.set({ count: 1 });
  off();
  store.set({ count: 2 });
  assert.equal(calls, 1, 'the listener ran once, then stayed detached');
});
