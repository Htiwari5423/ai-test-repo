import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../server.js';

describe('Health endpoint', () => {
  let server;
  let baseUrl;

  before(async () => {
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://localhost:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  test('FR-6: GET /health returns 200', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.strictEqual(res.status, 200);
  });

  test('FR-7: GET /health responds with JSON content type', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.ok(res.headers.get('content-type').includes('application/json'));
  });

  test('FR-8: GET /health body is exactly {"status":"ok"}', async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();
    assert.deepStrictEqual(body, { status: 'ok' });
  });

  test('FR-14: GET /api/config returns 200 and a JSON object with an agents array', async () => {
    const res = await fetch(`${baseUrl}/api/config`);
    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get('content-type').includes('application/json'));
    const body = await res.json();
    assert.ok(body !== null && typeof body === 'object');
    assert.ok(Array.isArray(body.agents));
  });

  test('FR-8 edge: GET /health/ returns 404', async () => {
    const res = await fetch(`${baseUrl}/health/`);
    assert.strictEqual(res.status, 404);
  });

  test('FR-8 edge: POST /health returns 404 or 405', async () => {
    const res = await fetch(`${baseUrl}/health`, { method: 'POST' });
    assert.ok(res.status === 404 || res.status === 405);
  });
});
