import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../functions/_lib/security.js';

test('escapeHtml: escapes an XSS payload', () => {
  assert.equal(
    escapeHtml('<script>alert("x")</script>'),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'
  );
});

test('escapeHtml: escapes ampersand', () => {
  assert.equal(escapeHtml('a & b'), 'a &amp; b');
});

test('escapeHtml: null/undefined -> empty string', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('escapeHtml: non-string coerced', () => {
  assert.equal(escapeHtml(42), '42');
});

test('escapeHtml: single quote escaped', () => {
  assert.equal(escapeHtml("it's"), 'it&#39;s');
});
