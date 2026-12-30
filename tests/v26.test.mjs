import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshWorkspace } from '../src/seed.ts';
import { accents, parseBackup, profileSchema, themes } from '../src/domain.ts';

const workspace = freshWorkspace('2026-06-17', 'UTC');
const restore = (profile) => parseBackup(JSON.stringify({ ...workspace, profile })).profile;

test('Appearance survives backup and accepts v2.5 profiles without new fields', () => {
  const previous = restore(workspace.profile);
  assert.equal(previous.theme, 'System');
  assert.equal(previous.accent, undefined);
  assert.equal(previous.compact, undefined);
  for (const theme of themes) for (const accent of accents) {
    const profile = { ...previous, theme, accent, compact: true };
    assert.deepEqual(restore(profile), profile);
  }
});

test('Malformed theme and spacing preferences cannot reach the renderer', () => {
  for (const invalid of [{ theme: 'Midnight' }, { accent: '#fff' }, { compact: 'false' }])
    assert.equal(profileSchema.safeParse({ ...workspace.profile, ...invalid }).success, false);
});
