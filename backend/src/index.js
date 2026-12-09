const { createApp } = require('./app');
const { createPgRepo } = require('./repo');

async function main() {
  const repo = createPgRepo({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  // Retry: the DB may still be starting (compose / k8s ordering is not guaranteed).
  for (let i = 1; ; i++) {
    try { await repo.init(); break; }
    catch (e) {
      if (i >= 30) throw e;
      console.log(`DB not ready (${e.code || e.message}), retry ${i}/30`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  const port = Number(process.env.PORT || 3000);
  const server = createApp(repo).listen(port, () => console.log(`API listening on ${port}`));
  const stop = () => server.close(() => repo.close().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
main().catch((e) => { console.error(e); process.exit(1); });
