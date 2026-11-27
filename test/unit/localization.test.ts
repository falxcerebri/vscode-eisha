import * as assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';

const root = path.resolve(__dirname, '../../..');
const readJson = (file: string): Record<string, string> =>
  JSON.parse(readFileSync(path.join(root, file), 'utf8')) as Record<string, string>;

describe('package.json strings', () => {
  const manifest = readFileSync(path.join(root, 'package.json'), 'utf8');
  const used = [...new Set([...manifest.matchAll(/"%([^%"]+)%"/g)].map((m) => m[1]))];

  it('are all defined in English and Japanese', () => {
    const en = readJson('package.nls.json');
    const ja = readJson('package.nls.ja.json');
    assert.ok(used.length > 0);
    for (const key of used) {
      assert.ok(en[key], `package.nls.json lacks ${key}`);
      assert.ok(ja[key], `package.nls.ja.json lacks ${key}`);
    }
    assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
    assert.deepEqual(Object.keys(en).sort(), [...used].sort());
  });
});

describe('runtime strings', () => {
  const sources = readdirSync(path.join(root, 'src'))
    .filter((name) => name.endsWith('.ts'))
    .map((name) => readFileSync(path.join(root, 'src', name), 'utf8'))
    .join('\n');
  const used = [
    ...new Set(
      [...sources.matchAll(/l10n\.t\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g)].map((m) =>
        (m[1] ?? m[2]).replace(/\\'/g, "'"),
      ),
    ),
  ];

  it('all have a Japanese translation', () => {
    const en = readJson('l10n/bundle.l10n.json');
    const ja = readJson('l10n/bundle.l10n.ja.json');
    assert.ok(used.length > 0);
    for (const text of used) {
      assert.equal(en[text], text, `bundle.l10n.json lacks: ${text}`);
      assert.ok(ja[text], `bundle.l10n.ja.json lacks: ${text}`);
    }
    assert.deepEqual(Object.keys(ja).sort(), [...used].sort());
  });

  it('keep their placeholders in Japanese', () => {
    const ja = readJson('l10n/bundle.l10n.ja.json');
    for (const [text, translated] of Object.entries(ja)) {
      assert.deepEqual(translated.match(/\{\d\}/g)?.sort() ?? [], text.match(/\{\d\}/g)?.sort() ?? [], text);
    }
  });
});
