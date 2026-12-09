// Returns { value } or { error } for a task payload.
function validateTask(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Body must be a JSON object' };
  }
  const value = {};
  if (!partial || 'title' in body) {
    if (typeof body.title !== 'string' || body.title.trim() === '') {
      return { error: 'title is required (non-empty string)' };
    }
    if (body.title.trim().length > 200) return { error: 'title must be at most 200 characters' };
    value.title = body.title.trim();
  }
  if ('done' in body) {
    if (typeof body.done !== 'boolean') return { error: 'done must be a boolean' };
    value.done = body.done;
  }
  if (partial && Object.keys(value).length === 0) return { error: 'Nothing to update' };
  return { value };
}
module.exports = { validateTask };
