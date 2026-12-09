import { useEffect, useState } from 'react';

const API = '/api/tasks';

async function request(url, options) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState(null); // { id, title }
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const load = () => request(API).then(setTasks).catch((e) => setError(e.message)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const run = async (fn) => {
    setError('');
    try { await fn(); await load(); } catch (e) { setError(e.message); }
  };

  const add = (e) => {
    e.preventDefault();
    run(async () => {
      await request(API, { method: 'POST', body: JSON.stringify({ title }) });
      setTitle('');
    });
  };
  const toggle = (t) => run(() => request(`${API}/${t.id}`, { method: 'PUT', body: JSON.stringify({ done: !t.done }) }));
  const remove = (t) => run(() => request(`${API}/${t.id}`, { method: 'DELETE' }));
  const saveEdit = () => run(async () => {
    await request(`${API}/${editing.id}`, { method: 'PUT', body: JSON.stringify({ title: editing.title }) });
    setEditing(null);
  });

  const doneCount = tasks.filter((t) => t.done).length;
  const visible = tasks.filter((t) => filter === 'all' || (filter === 'done' ? t.done : !t.done));

  return (
    <main>
      <h1>Task Manager - MP5 DevOps (v2)</h1>
      {error && (
        <div className="error" role="alert">
          <span>{error}</span>
          <button type="button" className="dismiss" onClick={() => setError('')} aria-label="Dismiss error">×</button>
        </div>
      )}
      <form onSubmit={add}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New task" maxLength={200} aria-label="New task" />
        <button type="submit">Add</button>
      </form>
      <div className="toolbar">
        <span className="counter">{tasks.length} tasks · {doneCount} done</span>
        <div className="tabs" role="group" aria-label="Filter tasks">
          {['all', 'active', 'done'].map((f) => (
            <button key={f} type="button" className={filter === f ? 'tab active' : 'tab'} onClick={() => setFilter(f)} aria-pressed={filter === f}>
              {f[0].toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>
      {loading && <p className="state" role="status">Loading tasks…</p>}
      <ul>
        {visible.map((t) => (
          <li key={t.id}>
            <input type="checkbox" checked={t.done} onChange={() => toggle(t)} aria-label={`Mark "${t.title}" as done`} />
            {editing?.id === t.id ? (
              <>
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} maxLength={200} aria-label={`Edit title of ${t.title}`} />
                <button onClick={saveEdit}>Save</button>
                <button onClick={() => setEditing(null)}>Cancel</button>
              </>
            ) : (
              <>
                <span className={t.done ? 'done' : ''}>{t.title}</span>
                <button onClick={() => setEditing({ id: t.id, title: t.title })} aria-label={`Edit ${t.title}`}>Edit</button>
                <button onClick={() => remove(t)} aria-label={`Delete ${t.title}`}>Delete</button>
              </>
            )}
          </li>
        ))}
      </ul>
      {!loading && tasks.length === 0 && <p className="state">No tasks yet. Add your first one above!</p>}
      {!loading && tasks.length > 0 && visible.length === 0 && <p className="state">No {filter} tasks.</p>}
    </main>
  );
}
