// PostgreSQL repository. Same interface as the in-memory one used in tests.
const { Pool } = require('pg');

function createPgRepo(connectionConfig) {
  const pool = new Pool(connectionConfig);
  return {
    async init() {
      await pool.query(`CREATE TABLE IF NOT EXISTS tasks (
        id SERIAL PRIMARY KEY,
        title VARCHAR(200) NOT NULL,
        done BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    },
    async ping() { await pool.query('SELECT 1'); },
    async list() { return (await pool.query('SELECT * FROM tasks ORDER BY id')).rows; },
    async create({ title }) {
      return (await pool.query('INSERT INTO tasks(title) VALUES($1) RETURNING *', [title])).rows[0];
    },
    async update(id, { title, done }) {
      return (await pool.query(
        'UPDATE tasks SET title=COALESCE($2,title), done=COALESCE($3,done) WHERE id=$1 RETURNING *',
        [id, title ?? null, done ?? null])).rows[0];
    },
    async remove(id) { return (await pool.query('DELETE FROM tasks WHERE id=$1', [id])).rowCount > 0; },
    async close() { await pool.end(); },
  };
}
module.exports = { createPgRepo };
