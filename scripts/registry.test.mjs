import assert from 'node:assert/strict';
import { validate } from './registry.mjs';

const ok = { name: 'X', description: 'Y', repository: 'https://gitlab.com/a/b.git', author: { name: 'A' } };
assert.deepEqual(validate('my-plugin', ok), []);
assert.ok(validate('My_Plugin', ok).length);
assert.ok(validate('p', { ...ok, repository: 'git@github.com:a/b.git' }).length);
assert.ok(validate('p', { ...ok, author: {} }).length);
assert.ok(validate('p', { ...ok, extra: 1 }).length);
assert.ok(validate('p', { ...ok, tags: ['a', 'a'] }).length);
assert.deepEqual(validate('p', { ...ok, path: 'plugins/foo' }), []);
assert.ok(validate('bootstrap', ok).length);
assert.ok(validate('p', { ...ok, name: ' Bootstrap ' }).length);
assert.ok(validate('multivac', ok).length);
assert.ok(validate('p', { ...ok, name: 'MultiVac' }).length);
for (const path of ['/abs', '../up', 'a/../b', 'a//b', 'a/', '.', ''])
  assert.ok(validate('p', { ...ok, path }).length, path);
console.log('ok');
