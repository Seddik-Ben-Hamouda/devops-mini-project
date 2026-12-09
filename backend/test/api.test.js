const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

// In-memory repo so tests need no database.
function memRepo() {
  let rows = [], seq = 1;
  return {
    async ping() {},
    async list() { return rows; },
    async create({ title }) { const r = { id: seq++, title, done: false }; rows.push(r); return r; },
    async update(id, p) { const r = rows.find((x) => x.id === id); if (r) Object.assign(r, p); return r; },
    async remove(id) { const n = rows.length; rows = rows.filter((x) => x.id !== id); return rows.length < n; },
  };
}

let server, base;
before(async () => {
  server = createApp(memRepo()).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = (method, path, body) => fetch(base + path, {
  method, headers: { 'content-type': 'application/json' },
  body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
});

test('GET /health returns ok', async () => {
  const r = await call('GET', '/health');
  assert.strictEqual(r.status, 200);
  assert.strictEqual((await r.json()).status, 'ok');
});

test('full CRUD flow', async () => {
  let r = await call('POST', '/api/tasks', { title: '  Write report ' });
  assert.strictEqual(r.status, 201);
  const t = await r.json();
  assert.strictEqual(t.title, 'Write report');
  assert.strictEqual(t.done, false);

  r = await call('PUT', `/api/tasks/${t.id}`, { done: true });
  assert.strictEqual((await r.json()).done, true);

  r = await call('GET', '/api/tasks');
  assert.strictEqual((await r.json()).length, 1);

  r = await call('DELETE', `/api/tasks/${t.id}`);
  assert.strictEqual(r.status, 204);
  r = await call('DELETE', `/api/tasks/${t.id}`);
  assert.strictEqual(r.status, 404);
});

test('rejects invalid input', async () => {
  for (const body of [{}, { title: '' }, { title: 5 }, { title: 'x'.repeat(201) }, []]) {
    assert.strictEqual((await call('POST', '/api/tasks', body)).status, 400, JSON.stringify(body));
  }
  assert.strictEqual((await call('POST', '/api/tasks', '{bad json')).status, 400);
  assert.strictEqual((await call('PUT', '/api/tasks/1', { done: 'yes' })).status, 400);
  assert.strictEqual((await call('PUT', '/api/tasks/abc', { done: true })).status, 400);
});

test('update of missing task returns 404', async () => {
  assert.strictEqual((await call('PUT', '/api/tasks/9999', { done: true })).status, 404);
});

test('GET /metrics exposes Prometheus metrics', async () => {
  await call('GET', '/health');
  const res = await call('GET', '/metrics');
  assert.strictEqual(res.status, 200);
  const text = await res.text();
  assert.match(text, /process_cpu_user_seconds_total/);
  assert.match(text, /http_request_duration_seconds_count\{[^}]*route="\/health"/);
});

test('GET /api/tasks filters by done', async () => {
  const a = await (await call('POST', '/api/tasks', { title: 'filter-a' })).json();
  const b = await (await call('POST', '/api/tasks', { title: 'filter-b' })).json();
  await call('PUT', `/api/tasks/${a.id}`, { done: true });
  let list = await (await call('GET', '/api/tasks?done=true')).json();
  assert.ok(list.some((t) => t.id === a.id) && list.every((t) => t.done === true));
  list = await (await call('GET', '/api/tasks?done=false')).json();
  assert.ok(list.some((t) => t.id === b.id) && list.every((t) => t.done === false));
  assert.strictEqual((await call('GET', '/api/tasks?done=maybe')).status, 400);
});

test('GET /api/tasks/stats returns counts', async () => {
  const all = await (await call('GET', '/api/tasks')).json();
  const done = all.filter((t) => t.done).length;
  const r = await call('GET', '/api/tasks/stats');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(await r.json(), { total: all.length, done, pending: all.length - done });
});

test('GET /api/tasks searches by title, combinable with done', async () => {
  const a = await (await call('POST', '/api/tasks', { title: 'Zebra Alpha' })).json();
  const b = await (await call('POST', '/api/tasks', { title: 'zebra beta' })).json();
  await call('PUT', `/api/tasks/${a.id}`, { done: true });
  let list = await (await call('GET', '/api/tasks?q=ZEBRA')).json();
  assert.deepStrictEqual(list.map((t) => t.id).sort(), [a.id, b.id].sort());
  list = await (await call('GET', '/api/tasks?q=zebra&done=false')).json();
  assert.deepStrictEqual(list.map((t) => t.id), [b.id]);
  list = await (await call('GET', '/api/tasks?q=nomatchxyz')).json();
  assert.strictEqual(list.length, 0);
});
