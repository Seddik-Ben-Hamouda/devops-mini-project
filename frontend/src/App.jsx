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

  const load = () => request(API).then(setTasks).catch((e) => setError(e.message));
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

  return (
    <main>
      <h1>Task Manager - MP5 DevOps (v2)</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <form onSubmit={add}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New task" maxLength={200} aria-label="New task" />
        <button type="submit">Add</button>
      </form>
      <ul>
        {tasks.map((t) => (
          <li key={t.id}>
            <input type="checkbox" checked={t.done} onChange={() => toggle(t)} aria-label="done" />
            {editing?.id === t.id ? (
              <>
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} maxLength={200} />
                <button onClick={saveEdit}>Save</button>
                <button onClick={() => setEditing(null)}>Cancel</button>
              </>
            ) : (
              <>
                <span className={t.done ? 'done' : ''}>{t.title}</span>
                <button onClick={() => setEditing({ id: t.id, title: t.title })}>Edit</button>
                <button onClick={() => remove(t)}>Delete</button>
              </>
            )}
          </li>
        ))}
      </ul>
      {tasks.length === 0 && <p>No tasks yet.</p>}
    </main>
  );
}
