// Estimates workshop API spend from Claude Code's local transcripts.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

// --- Paths: everything is resolved from where this file lives ---
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(scriptDir, '..');
const repoRoot = path.resolve(skillDir, '..', '..', '..');
const config = JSON.parse(fs.readFileSync(path.join(skillDir, 'budget.config.json'), 'utf8'));

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  const value = i === -1 ? null : args[i + 1];
  return value && !value.startsWith('--') ? value : null;
}; 

const claudeDir = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), '.claude');
const projectsDir = path.join(claudeDir, 'projects');

// --- Find every transcript, including subagent ones in subfolders ---
function listJsonl(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return listJsonl(full);
    return e.name.endsWith('.jsonl') ? [full] : [];
  });
}

// --- Only count sessions that ran inside this repo ---
const norm = (p) => path.resolve(p).toLowerCase();
const root = norm(repoRoot);
const inRepo = (cwd) => !!cwd && (norm(cwd) === root || norm(cwd).startsWith(root + path.sep));

// --- Pricing ---
function priceFor(model) {
  const key = Object.keys(config.prices).find((k) => model.toLowerCase().includes(k));
  return key ? config.prices[key] : null;
}

function costOf(u, p) {
  const write1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const write5m = u.cache_creation?.ephemeral_5m_input_tokens
    ?? (u.cache_creation_input_tokens ?? 0) - write1h;
  const input = u.input_tokens ?? 0;
  const read = u.cache_read_input_tokens ?? 0;
  const promptSize = input + write5m + write1h + read;
  const mult = p.longContextThreshold && promptSize > p.longContextThreshold
    ? p.longContextMultiplier : 1;
  return mult * (
    input * p.input +
    (u.output_tokens ?? 0) * p.output +
    write5m * p.cacheWrite5m +
    write1h * p.cacheWrite1h +
    read * p.cacheRead
  ) / 1_000_000;
}

// --- Main loop ---
const since = new Date(config.since ?? 0);
const seen = new Set();
const byModel = {};
const byDay = {};
const unknown = new Set();
let total = 0;

for (const file of listJsonl(projectsDir)) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }

    const u = e.message?.usage;
    const model = e.message?.model ?? 'unknown';
    if (e.type !== 'assistant' || !u || model === '<synthetic>') continue;
    if (!inRepo(e.cwd) || new Date(e.timestamp) < since) continue;

    const id = `${e.message.id}:${e.requestId}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const p = priceFor(model);
    if (!p) { unknown.add(model); continue; }

    const c = costOf(u, p);
    total += c;
    byModel[model] = (byModel[model] ?? 0) + c;
    const day = e.timestamp.slice(0, 10);
    byDay[day] = (byDay[day] ?? 0) + c;
  }
}

// --- Optional: save this machine's total for the team ---
const usd = (n) => `$${n.toFixed(2)}`;
const usageDir = path.join(repoRoot, 'usage');
const name = flag('--save');
if (name) {
  fs.mkdirSync(usageDir, { recursive: true });
  fs.writeFileSync(
    path.join(usageDir, `${name}.json`),
    JSON.stringify({ name, cost: total, updated: new Date().toISOString() }, null, 2),
  );
}

// --- Report ---
const b = config.budget;
console.log(`This machine: ${usd(total)} of ${usd(b)} (${(total / b * 100).toFixed(1)}%)`);
for (const [m, c] of Object.entries(byModel)) console.log(`  ${m}: ${usd(c)}`);
console.log('By day:');
for (const [d, c] of Object.entries(byDay).sort()) console.log(`  ${d}: ${usd(c)}`);

if (args.includes('--team') && fs.existsSync(usageDir)) {
  const people = fs.readdirSync(usageDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(usageDir, f), 'utf8')));
  const team = people.reduce((s, x) => s + x.cost, 0);
  console.log(`\nTeam: ${usd(team)} of ${usd(b)}, ${usd(b - team)} left`);
  for (const x of people) console.log(`  ${x.name}: ${usd(x.cost)} (updated ${x.updated.slice(0, 16)})`);
}

if (unknown.size) console.log(`\nNo price for: ${[...unknown].join(', ')}. Add it to budget.config.json`);