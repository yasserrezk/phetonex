import { auth } from './firebase';

async function call(path, opts = {}) {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('You must be signed in first.');
  const token = await currentUser.getIdToken();
  const response = await fetch(`/api${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${token}`, ...opts.headers }
  });
  if (!response.ok) {
    let message = `${path} (${response.status})`;
    try {
      const body = await response.json();
      if (body.error) message = body.error;
    } catch { /* keep status-based message */ }
    throw new Error(message);
  }
  return response.status === 204 ? null : response;
}

export const me = () => call('/me').then(response => response.json());
export const login = (name, role) => call('/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name, role })
}).then(response => response.json());
export const listImages = () => call('/images').then(response => response.json());
export const fetchImage = id => call(`/images/${encodeURIComponent(id)}`).then(response => response.arrayBuffer());
export const withdraw = id => call(`/images/${encodeURIComponent(id)}/consent`, { method: 'DELETE' });
export const uploadImage = (ciphertext, kem, iv, meta) => call('/images', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/octet-stream',
    kem,
    iv,
    meta: JSON.stringify(meta)
  },
  body: ciphertext
}).then(response => response.json());
export const pqKey = () => fetch('/api/pq-key', { cache: 'no-store' }).then(async response => {
  if (!response.ok) throw new Error(`Could not load encryption key (${response.status})`);
  return response.json();
});
