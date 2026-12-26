import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const html = readFileSync(path.join(publicDir, 'index.html'), 'utf8');
const js = readFileSync(path.join(publicDir, 'app.js'), 'utf8');

test('public page links, resource paths and accessibility references resolve', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size, 'IDs must be unique');
  for (const [,ref] of html.matchAll(/(?:href="#|aria-controls="|for=")([^"]+)"/g)) {
    assert.ok(ids.includes(ref), 'Missing target: '+ref);
  }
  for (const [,resource] of html.matchAll(/(?:src|href)="\/(?!\/)([^"?]+)(?:\?[^"]*)?"/g)) {
    assert.ok(existsSync(path.join(publicDir,resource)), 'Missing resource: '+resource);
  }
  for(const existing of ['install','how-it-works','agents','features','architecture','studio','story']) assert.ok(ids.includes(existing));
  for (const [,ref] of html.matchAll(/data-copy="([^"]+)"/g)) {
    assert.ok(ids.includes(ref), 'Missing copy target: '+ref);
  }
  assert.match(html, /<code id="hero-code">npm install -g local-brain-mcp<\/code>/);
  assert.doesNotThrow(() => new Script(js));
});

test('v2 demo and release messaging distinguish sample data and unpublished candidate', () => {
  assert.match(html,/Sample data/);
  assert.match(html,/no real project data/);
  assert.match(html,/RC · not on npm/);
  assert.match(html,/npm stable v1\.3\.1/);
  assert.match(html,/node dist\/cli\.js studio --repo \./);
  for(const view of ['memories','sessions','diagnostics']) {
    assert.match(html,new RegExp('data-panel="'+view+'"'));
    assert.match(html,new RegExp('id="'+view+'-panel"'));
  }
  assert.doesNotMatch(js,/\bfetch\s*\(|XMLHttpRequest|WebSocket/);
  assert.doesNotMatch(js,/\.innerHTML\s*=/);
});
