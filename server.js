import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import crypto from 'crypto';

const { OPENROUTER_API_KEY, GITHUB_TOKEN, PORT = 3000 } = process.env;
const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.static('public'));

const J = 'Respond with ONLY valid JSON. No markdown fences, no commentary.';
const DEFAULTS = {
  repo: '',
  agents: {
    requirements: {
      label: 'Requirements Analyst', model: 'anthropic/claude-sonnet-4.5',
      instructions: `You turn a short user request into a detailed, testable requirements document. Output markdown with: Goal, User stories, Functional requirements (numbered), Non-functional requirements, Acceptance criteria, Assumptions and open questions. Stay in the scope the user asked for; never invent features. Use the repo file list to ground requirements in the existing codebase.`
    },
    planner: {
      label: 'Planner / Architect', model: 'openai/gpt-4.1',
      instructions: `You are a senior software architect. Given requirements and a repo file list, produce a minimal implementation plan: ordered steps and the exact files to create or modify (prefer modifying existing files, max 12 files). ${J}`
    },
    developer: {
      label: 'Developer', model: 'anthropic/claude-sonnet-4.5',
      instructions: `You are a careful senior engineer. Implement the plan exactly. For every file return its COMPLETE new contents (never diffs, never "rest unchanged" placeholders). Match existing code style, keep changes minimal, add tests if the repo already has a test setup. ${J}`
    },
    reviewer: {
      label: 'Reviewer', model: 'google/gemini-2.5-pro',
      instructions: `You review a proposed change against the requirements. Check correctness, missed requirements, security issues and breaking changes. Write a short PR title, a plain-English summary a non-technical approver can understand, and a list of risks. ${J}`
    }
  }
};

const CFG = 'config.json';
const loadCfg = () => {
  const s = fs.existsSync(CFG) ? JSON.parse(fs.readFileSync(CFG, 'utf8')) : {};
  const agents = {};
  for (const k in DEFAULTS.agents) agents[k] = { ...DEFAULTS.agents[k], ...(s.agents?.[k] || {}) };
  return { repo: s.repo ?? '', agents };
};

async function llm(role, content) {
  const a = loadCfg().agents[role];
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: a.model, messages: [{ role: 'system', content: a.instructions }, { role: 'user', content }] })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`OpenRouter (${a.model}): ${j.error?.message || r.statusText}`);
  return j.choices[0].message.content;
}
const asJson = t => JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));

async function gh(path, opts = {}, raw = false) {
  const r = await fetch('https://api.github.com' + path, {
    ...opts,
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`, 'User-Agent': 'multi-ai-dev', 'Content-Type': 'application/json',
      Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json'
    }
  });
  if (!r.ok) throw new Error(`GitHub ${r.status} ${path}: ${(await r.text()).slice(0, 200)}`);
  return raw ? r.text() : r.json();
}

const runs = {};
const say = (run, msg) => run.log.push(`${new Date().toLocaleTimeString()}  ${msg}`);
const safePath = p => typeof p === 'string' && p && !p.startsWith('/') && !p.includes('..');

async function start(run) {
  try {
    const info = await gh(`/repos/${run.repo}`);
    run.base = info.default_branch;
    const tree = await gh(`/repos/${run.repo}/git/trees/${run.base}?recursive=1`);
    run.paths = tree.tree
      .filter(x => x.type === 'blob' && !/node_modules|package-lock|\.lock$|\.(png|jpe?g|gif|ico|svg|woff2?|pdf)$/i.test(x.path))
      .map(x => x.path).slice(0, 500);
    say(run, `Repo ${run.repo} (${run.base}), ${run.paths.length} files indexed`);

    say(run, `Requirements agent working…`);
    run.requirements = await llm('requirements', `User request:\n${run.prompt}\n\nRepo files:\n${run.paths.join('\n')}`);

    say(run, `Planner working…`);
    run.plan = asJson(await llm('planner',
      `Requirements:\n${run.requirements}\n\nRepo files:\n${run.paths.join('\n')}\n\nReturn: {"summary":"","steps":["..."],"files":[{"path":"","action":"create|modify","why":""}]}`));
    await develop(run);
  } catch (e) { run.status = 'failed'; say(run, 'ERROR: ' + e.message); }
}

async function develop(run, feedback = '') {
  run.status = 'running';
  const files = [];
  for (const f of run.plan.files.slice(0, 15)) {
    if (!safePath(f.path)) continue;
    let current = null;
    if (f.action !== 'create') {
      try { current = await gh(`/repos/${run.repo}/contents/${encodeURI(f.path)}?ref=${run.base}`, {}, true); } catch {}
    }
    files.push({ path: f.path, current });
  }
  say(run, feedback ? 'Developer revising based on your feedback…' : 'Developer writing code…');
  const out = asJson(await llm('developer',
    `Requirements:\n${run.requirements}\n\nPlan:\n${JSON.stringify(run.plan)}\n\nCurrent files:\n` +
    files.map(f => `--- ${f.path} ---\n${f.current ?? '(new file)'}`).join('\n') +
    (feedback ? `\n\nThe approver asked for changes:\n${feedback}\n\nYour previous attempt:\n${JSON.stringify(run.changes)}` : '') +
    `\n\nReturn: {"files":[{"path":"","content":""}]}`));
  const currentByPath = Object.fromEntries(files.map(f => [f.path, f.current]));
  run.changes = out.files.filter(f => safePath(f.path) && typeof f.content === 'string').map(f => ({
    path: f.path,
    content: f.content,
    original_content: currentByPath[f.path] ?? null
  }));

  say(run, 'Reviewer checking…');
  run.review = asJson(await llm('reviewer',
    `Requirements:\n${run.requirements}\n\nProposed files:\n` + run.changes.map(f => `--- ${f.path} ---\n${f.content}`).join('\n') +
    `\n\nReturn: {"title":"","summary":"","risks":["..."]}`));
  run.status = 'awaiting_approval';
  say(run, 'Waiting for your approval');
}

async function openPR(run) {
  const r = run.repo, branch = `ai/${Date.now().toString(36)}`;
  const ref = await gh(`/repos/${r}/git/ref/heads/${run.base}`);
  await gh(`/repos/${r}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: ref.object.sha }) });
  for (const f of run.changes) {
    let sha;
    try { sha = (await gh(`/repos/${r}/contents/${encodeURI(f.path)}?ref=${branch}`)).sha; } catch {}
    await gh(`/repos/${r}/contents/${encodeURI(f.path)}`, {
      method: 'PUT',
      body: JSON.stringify({ message: `${run.review.title}: ${f.path}`, content: Buffer.from(f.content).toString('base64'), branch, sha })
    });
  }
  const body = `${run.review.summary}\n\n**Risks**\n${(run.review.risks || []).map(x => '- ' + x).join('\n')}\n\n---\n<details><summary>Requirements</summary>\n\n${run.requirements}\n</details>\n\n_Generated by Multi-AI Dev and approved by a human._`;
  const pr = await gh(`/repos/${r}/pulls`, { method: 'POST', body: JSON.stringify({ title: run.review.title, head: branch, base: run.base, body }) });
  run.prUrl = pr.html_url;
}

app.get('/api/config', (_, res) => res.json(loadCfg()));
app.put('/api/config', (req, res) => { fs.writeFileSync(CFG, JSON.stringify(req.body, null, 2)); res.json({ ok: true }); });
app.get('/api/models', async (_, res) => {
  try { const j = await (await fetch('https://openrouter.ai/api/v1/models')).json(); res.json(j.data.map(m => m.id)); }
  catch { res.json([]); }
});

app.post('/api/runs', (req, res) => {
  const { prompt, repo } = req.body;
  if (!prompt || !/^[\w.-]+\/[\w.-]+$/.test(repo || '')) return res.status(400).json({ error: 'Need a prompt and repo as owner/name' });
  if (!OPENROUTER_API_KEY || !GITHUB_TOKEN) return res.status(400).json({ error: 'Set OPENROUTER_API_KEY and GITHUB_TOKEN in .env' });
  const run = { id: crypto.randomUUID(), prompt, repo, status: 'running', log: [] };
  runs[run.id] = run; start(run); res.json({ id: run.id });
});
app.get('/api/runs/:id', (req, res) => {
  const { paths, ...run } = runs[req.params.id] || {};
  run.id ? res.json(run) : res.status(404).json({ error: 'not found' });
});
app.post('/api/runs/:id/approve', async (req, res) => {
  const run = runs[req.params.id];
  if (run?.status !== 'awaiting_approval') return res.status(400).json({ error: 'Not awaiting approval' });
  run.status = 'creating_pr'; say(run, 'Approved. Creating branch and PR…');
  try { await openPR(run); run.status = 'done'; say(run, 'PR created: ' + run.prUrl); }
  catch (e) { run.status = 'failed'; say(run, 'ERROR: ' + e.message); }
  res.json({ ok: true });
});
app.post('/api/runs/:id/reject', (req, res) => {
  const run = runs[req.params.id];
  if (run?.status !== 'awaiting_approval') return res.status(400).json({ error: 'Not awaiting approval' });
  const fb = (req.body.feedback || '').trim();
  if (!fb) { run.status = 'rejected'; say(run, 'Rejected. No PR created.'); return res.json({ ok: true }); }
  develop(run, fb).catch(e => { run.status = 'failed'; say(run, 'ERROR: ' + e.message); });
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Multi-AI Dev running at http://localhost:${PORT}`));
