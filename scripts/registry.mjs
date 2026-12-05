#!/usr/bin/env node
// Validates plugins/*.json and (with --build) writes index.json.
// Usage: node scripts/registry.mjs [--check-remote] [--build]
// ponytail: hand-rolled checks mirror plugin.schema.json, swap for ajv if the schema grows.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const dir = new URL('../plugins/', import.meta.url);
const args = process.argv.slice(2);
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTPS = /^https:\/\/\S+$/;
// Relative subfolder: segments without leading slash, '.' or '..'.
const PATH = /^(?!\.\.?(\/|$))[^/\s]+(\/(?!\.\.?(\/|$))[^/\s]+)*$/;
const RESERVED = new Set(['bootstrap', 'multivac']);
const KEYS = new Set(['$schema', 'name', 'description', 'repository', 'path', 'ref', 'author', 'homepage', 'license', 'tags']);

export function validate(id, p) {
  const e = [];
  const str = (v) => typeof v === 'string' && v.trim().length > 0;
  if (!ID.test(id)) e.push('filename must be kebab-case: plugins/<id>.json');
  if (RESERVED.has(id) || (str(p.name) && RESERVED.has(p.name.trim().toLowerCase()))) e.push(`"${id}": reserved name, not accepted`);
  for (const k of Object.keys(p)) if (!KEYS.has(k)) e.push(`unknown field "${k}"`);
  if (!str(p.name) || p.name.length > 80) e.push('name: required, max 80 chars');
  if (!str(p.description) || p.description.length > 300) e.push('description: required, max 300 chars');
  if (!str(p.repository) || !HTTPS.test(p.repository)) e.push('repository: required https git URL');
  if (p.path !== undefined && (!str(p.path) || !PATH.test(p.path))) e.push('path: relative folder inside the repo, e.g. "plugins/foo" (no leading /, no ..)');
  if (p.ref !== undefined && !str(p.ref)) e.push('ref: must be a non-empty string');
  if (!p.author || !str(p.author.name)) e.push('author.name: required');
  if (p.author?.github !== undefined && !/^[A-Za-z0-9-]+$/.test(p.author.github)) e.push('author.github: invalid username');
  if (p.author?.url !== undefined && !HTTPS.test(p.author.url)) e.push('author.url: must be https');
  if (p.homepage !== undefined && !HTTPS.test(p.homepage)) e.push('homepage: must be https');
  if (p.tags !== undefined && (!Array.isArray(p.tags) || p.tags.some((t) => !/^[a-z0-9-]+$/.test(t)) || new Set(p.tags).size !== p.tags.length))
    e.push('tags: unique lowercase kebab-case strings');
  return e;
}

function remoteOk(url, ref) {
  try {
    execFileSync('git', ['ls-remote', '--exit-code', url, ...(ref ? [ref] : ['HEAD'])], {
      stdio: 'ignore', timeout: 30_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return true;
  } catch { return false; }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const plugins = [];
  const repos = new Map();
  let failed = false;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const id = file.slice(0, -5);
    let p, errors;
    try { p = JSON.parse(readFileSync(new URL(file, dir), 'utf8')); errors = validate(id, p); }
    catch (err) { errors = [`invalid JSON: ${err.message}`]; }
    if (!errors.length) {
      // One repo may host many plugins, so uniqueness is repo + path.
      const key = `${p.repository.toLowerCase().replace(/\/$/, '').replace(/\.git$/, '')}#${p.path ?? ''}`;
      if (repos.has(key)) errors.push(`repository${p.path ? ` path "${p.path}"` : ''} already registered by ${repos.get(key)}`);
      repos.set(key, id);
      if (args.includes('--check-remote') && !remoteOk(p.repository, p.ref)) errors.push(`repository not reachable: ${p.repository}`);
    }
    if (errors.length) { failed = true; console.error(`✗ plugins/${file}\n  - ${errors.join('\n  - ')}`); continue; }
    console.log(`✓ plugins/${file}`);
    const { $schema, ...entry } = p;
    plugins.push({ id, ...entry });
  }
  if (failed) process.exit(1);
  if (args.includes('--build')) {
    writeFileSync(new URL('../index.json', import.meta.url), JSON.stringify({ version: 1, plugins }, null, 2) + '\n');
    console.log(`wrote index.json (${plugins.length} plugins)`);
  }
}
