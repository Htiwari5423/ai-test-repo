import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { slugify } from '../src/slugify.js';

test('FR-1: slugify is a named export and is a function', () => {
  assert.strictEqual(typeof slugify, 'function');
});

test('FR-2: throws TypeError for null', () => {
  assert.throws(() => slugify(null), TypeError);
});

test('FR-2: throws TypeError for 42', () => {
  assert.throws(() => slugify(42), TypeError);
});

test('FR-2: throws TypeError for {}', () => {
  assert.throws(() => slugify({}), TypeError);
});

test('FR-2: throws TypeError for undefined', () => {
  assert.throws(() => slugify(undefined), TypeError);
});

test('FR-2: throws TypeError for []', () => {
  assert.throws(() => slugify([]), TypeError);
});

test('FR-2: throws TypeError for true', () => {
  assert.throws(() => slugify(true), TypeError);
});

test('FR-3: empty string returns empty string', () => {
  assert.strictEqual(slugify(''), '');
});

test('FR-3: whitespace-only string returns empty string', () => {
  assert.strictEqual(slugify('   '), '');
});

test('FR-3: tabs and newlines only returns empty string', () => {
  assert.strictEqual(slugify('\t\n '), '');
});

test('FR-4: lowercases Hello World', () => {
  assert.strictEqual(slugify('Hello World'), 'hello-world');
});

test('FR-4: lowercases UPPER CASE', () => {
  assert.strictEqual(slugify('UPPER CASE'), 'upper-case');
});

test('FR-5: trims leading and trailing whitespace', () => {
  const result = slugify('  leading and trailing  ');
  assert.strictEqual(result, 'leading-and-trailing');
  assert.ok(!result.startsWith('-'));
  assert.ok(!result.endsWith('-'));
});

test('FR-6: replaces runs of spaces and underscores with single hyphen', () => {
  assert.strictEqual(slugify('one__two   three'), 'one-two-three');
});

test('FR-6: mixed space underscore separators', () => {
  assert.strictEqual(slugify('a _ b'), 'a-b');
});

test('FR-7: removes punctuation', () => {
  assert.strictEqual(slugify('Hello, World! 2024'), 'hello-world-2024');
});

test('FR-7: removes currency and decimal', () => {
  assert.strictEqual(slugify('price: $10.99'), 'price-1099');
});

test('FR-8: collapses repeated hyphens a---b', () => {
  assert.strictEqual(slugify('a---b'), 'a-b');
});

test('FR-8: collapses repeated hyphens a---b---c', () => {
  assert.strictEqual(slugify('a---b---c'), 'a-b-c');
});

test('FR-9: strips leading and trailing hyphens', () => {
  assert.strictEqual(slugify('-leading-'), 'leading');
});

test('FR-9: underscores become hyphen then stripped', () => {
  assert.strictEqual(slugify('___'), '');
});

test('FR-9: strips hyphens around words', () => {
  assert.strictEqual(slugify('-a-b-'), 'a-b');
});

test('FR-10: returns a string', () => {
  assert.strictEqual(typeof slugify('Test'), 'string');
});

test('edge: only invalid characters returns empty string', () => {
  assert.strictEqual(slugify('@#$'), '');
});

test('edge: mixed tabs newlines spaces underscores', () => {
  assert.strictEqual(slugify('\tfoo\n bar__baz  '), 'foo-bar-baz');
});

test('edge: long string returns a string', () => {
  const input = 'a_b '.repeat(3000);
  const result = slugify(input);
  assert.strictEqual(typeof result, 'string');
});

=== FILE: package.json ===
{
  "name": "server",
  "version": "1.0.0",
  "type": "module",
  "description": "",
  "main": "server.js",
  "scripts": {
    "test": "node --test"
  },
  "keywords": [],
  "author": "",
  "license": "ISC"
}

