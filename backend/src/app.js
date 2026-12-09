const express = require('express');
const cors = require('cors');
const client = require('prom-client');
const { validateTask } = require('./validate');

function createApp(repo) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10kb' }));

  // Prometheus metrics (optional monitoring). Per-app registry so tests can create several apps.
  const registry = new client.Registry();
  client.collectDefaultMetrics({ register: registry });
  const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds', help: 'HTTP request duration',
    labelNames: ['method', 'route', 'status'], registers: [registry],
  });
  app.use((req, res, next) => {
    const end = httpDuration.startTimer();
    res.on('finish', () => end({ method: req.method, route: req.route ? req.route.path : 'unmatched', status: res.statusCode }));
    next();
  });
  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', registry.contentType);
    res.end(await registry.metrics());
  });

  // /health = liveness (process is up, shows serving pod). /ready = readiness (DB reachable).
  app.get('/health', (req, res) => res.json({ status: 'ok', version: require('../package.json').version, pod: process.env.HOSTNAME || 'local' }));
  app.get('/ready', async (req, res) => {
    try { await repo.ping(); res.json({ status: 'ready' }); }
    catch { res.status(503).json({ status: 'db unavailable' }); }
  });

  const parseId = (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: 'invalid id' }); return null; }
    return id;
  };

  app.get('/api/tasks/stats', async (req, res, next) => {
    try {
      const rows = await repo.list();
      const done = rows.filter((t) => t.done).length;
      res.json({ total: rows.length, done, pending: rows.length - done });
    } catch (e) { next(e); }
  });
  app.get('/api/tasks', async (req, res, next) => {
    try {
      let rows = await repo.list();
      const { done } = req.query;
      if (done !== undefined) {
        if (done !== 'true' && done !== 'false') return res.status(400).json({ error: 'done must be true or false' });
        rows = rows.filter((t) => t.done === (done === 'true'));
      }
      const { q } = req.query;
      if (typeof q === 'string' && q.trim()) {
        const needle = q.trim().toLowerCase();
        rows = rows.filter((t) => t.title.toLowerCase().includes(needle));
      }
      res.json(rows);
    } catch (e) { next(e); }
  });
  app.post('/api/tasks', async (req, res, next) => {
    try {
      const { value, error } = validateTask(req.body);
      if (error) return res.status(400).json({ error });
      res.status(201).json(await repo.create(value));
    } catch (e) { next(e); }
  });
  app.put('/api/tasks/:id', async (req, res, next) => {
    try {
      const id = parseId(req, res); if (id === null) return;
      const { value, error } = validateTask(req.body, { partial: true });
      if (error) return res.status(400).json({ error });
      const row = await repo.update(id, value);
      if (!row) return res.status(404).json({ error: 'not found' });
      res.json(row);
    } catch (e) { next(e); }
  });
  app.delete('/api/tasks/:id', async (req, res, next) => {
    try {
      const id = parseId(req, res); if (id === null) return;
      if (!(await repo.remove(id))) return res.status(404).json({ error: 'not found' });
      res.status(204).end();
    } catch (e) { next(e); }
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'internal error' });
  });
  return app;
}
module.exports = { createApp };
