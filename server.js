const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const runs = new Map();

function createRunId() {
  return 'run_' + Math.random().toString(36).slice(2, 10);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function newRun(repo, prompt) {
  const id = createRunId();
  const run = {
    id,
    repo,
    prompt,
    status: 'queued',
    log: [],
    requirements: null,
    plan: null,
    changes: null,
    createdAt: Date.now(),
  };
  runs.set(id, run);
  simulateRun(run);
  return run;
}

function addLog(run, message) {
  run.log.push(`[${new Date().toISOString()}] ${message}`);
}

async function simulateRun(run) {
  addLog(run, 'Run queued');
  await sleep(1000);
  run.status = 'running';
  addLog(run, 'Requirements agent working');
  await sleep(2000);
  run.requirements = {
    title: 'Requirements for: ' + (run.repo || 'repository'),
    summary: 'Analyzed repository and prompt: ' + (run.prompt || ''),
    risks: ['Scope creep', 'External API dependencies'],
  };
  addLog(run, 'Requirements complete');
  await sleep(1000);
  addLog(run, 'Planner working');
  await sleep(2000);
  run.plan = {
    count: 3,
    files: 'src/index.js\nsrc/components/App.jsx\nREADME.md',
  };
  addLog(run, 'Plan complete');
  await sleep(1000);
  addLog(run, 'Developer working');
  await sleep(2000);
  run.changes = `--- a/src/index.js\n+++ b/src/index.js\n@@ -1,3 +1,5 @@\n console.log('hello');\n+// agent change\n`;
  addLog(run, 'Code changes generated');
  run.status = 'awaiting_approval';
  addLog(run, 'Awaiting user approval');
}

app.post('/run', (req, res) => {
  const { repo, prompt } = req.body || {};
  if (!repo || !prompt) {
    return res.status(400).json({ error: 'repo and prompt are required' });
  }
  const run = newRun(repo, prompt);
  res.json({ id: run.id });
});

app.get('/run/:id', (req, res) => {
  const run = runs.get(req.params.id);
  if (!run) {
    return res.status(404).json({ error: 'not found' });
  }
  res.json({
    status: run.status,
    log: run.log.join('\n'),
    requirements: run.requirements,
    plan: run.plan,
    changes: run.changes,
  });
});

app.post('/act', (req, res) => {
  const { runId, action } = req.body || {};
  const run = runs.get(runId);
  if (!run) {
    return res.status(404).json({ error: 'not found' });
  }
  if (action === 'approve') {
    run.status = 'done';
    addLog(run, 'Approved by user');
  } else if (action === 'revise') {
    run.status = 'running';
    addLog(run, 'Revision requested');
  } else if (action === 'reject') {
    run.status = 'rejected';
    addLog(run, 'Rejected by user');
  } else {
    return res.status(400).json({ error: 'unknown action' });
  }
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Agent Run UI server listening on http://localhost:${PORT}`);
});