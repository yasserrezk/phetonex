import 'dotenv/config';
import express from 'express';
import pg from 'pg';
import admin from 'firebase-admin';
import { BlobServiceClient } from '@azure/storage-blob';
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { randomUUID, createDecipheriv } from 'node:crypto';
import { readFileSync } from 'node:fs';

function required(name) {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Missing required environment variable: ${name}`);
  return value.trim();
}

const firebaseJson = process.env.FIREBASE_SERVICE_ACCOUNT_FILE
  ? readFileSync(required('FIREBASE_SERVICE_ACCOUNT_FILE'), 'utf8')
  : required('FIREBASE_SERVICE_ACCOUNT');
const firebaseCredentials = JSON.parse(firebaseJson);
if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert(firebaseCredentials) });
}

const db = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : new pg.Pool();
const blobService = BlobServiceClient.fromConnectionString(required('AZURE_STORAGE_CONNECTION_STRING'));
const container = blobService.getContainerClient(process.env.AZURE_CONTAINER || 'plant-images');
const pqSecret = Buffer.from(required('PQ_SECRET_KEY'), 'base64');

if (pqSecret.length !==  /* ML-KEM-768 decapsulation key length */  2400) {
  throw new Error('PQ_SECRET_KEY is not a valid base64 ML-KEM-768 secret key. Generate a matching key pair with `npm run keys`.');
}

await db.query('SELECT 1');
await container.createIfNotExists();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

async function auth(req, res, next) {
  try {
    const authorization = req.headers.authorization || '';
    if (!authorization.startsWith('Bearer ')) return res.status(401).json({ error: 'unauthorized' });
    const decoded = await admin.auth().verifyIdToken(authorization.slice(7));
    req.fb = decoded;
    const { rows } = await db.query(
      'SELECT id, firebase_uid, phone, name, role, points, created_at FROM users WHERE firebase_uid=$1',
      [decoded.uid]
    );
    req.user = rows[0] || null;
    next();
  } catch (error) {
    console.error('Authentication failed:', error.message);
    res.status(401).json({ error: 'unauthorized' });
  }
}

function requireProfile(req, res, next) {
  if (!req.user) return res.status(403).json({ error: 'profile_required' });
  next();
}

app.get('/api/health', async (_req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

app.get('/api/pq-key', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ alg: 'ML-KEM-768+AES-256-GCM', publicKey: required('PQ_PUBLIC_KEY') });
});

// Register or update the profile only after the user has completed phone verification.
app.post('/api/auth/login', auth, async (req, res, next) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : null;
    const requestedRole = req.body?.role;
    const role = ['farmer', 'engineer', 'researcher'].includes(requestedRole) ? requestedRole : null;
    const { rows } = await db.query(
      `INSERT INTO users (firebase_uid, phone, name, role)
       VALUES ($1, $2, $3, COALESCE($4, 'farmer'))
       ON CONFLICT (firebase_uid) DO UPDATE
         SET name = COALESCE(NULLIF(EXCLUDED.name, ''), users.name),
             role = COALESCE($4, users.role),
             phone = COALESCE(EXCLUDED.phone, users.phone)
       RETURNING id, name, phone, role, points, created_at`,
      [req.fb.uid, req.fb.phone_number || null, name, role]
    );
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

app.get('/api/me', auth, (req, res) => {
  if (!req.user) return res.status(404).json({ error: 'profile_not_found' });
  res.json(req.user);
});

app.post(
  '/api/images',
  auth,
  requireProfile,
  express.raw({ type: 'application/octet-stream', limit: '6mb' }),
  async (req, res, next) => {
    let blobName;
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length < 17) {
        return res.status(400).json({ error: 'invalid_image_payload' });
      }
      const kem = req.get('kem');
      const iv = req.get('iv');
      if (!kem || !iv || Buffer.from(iv, 'base64').length !== 12) {
        return res.status(400).json({ error: 'invalid_encryption_metadata' });
      }
      let meta;
      try { meta = JSON.parse(req.get('meta') || '{}'); }
      catch { return res.status(400).json({ error: 'invalid_metadata' }); }

      const consent = meta.consent === true;
      const confidence = Number.isFinite(Number(meta.confidence)) ? Number(meta.confidence) : null;
      blobName = `${req.user.id}/${randomUUID()}.bin`;
      await container.getBlockBlobClient(blobName).uploadData(req.body, {
        blobHTTPHeaders: { blobContentType: 'application/octet-stream' }
      });

      const { rows } = await db.query(
        `INSERT INTO images (user_id, blob_name, kem_ct, iv, crop, disease, confidence, research_consent)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [req.user.id, blobName, kem, iv, meta.crop || null, meta.disease || null, confidence, consent]
      );
      if (consent) await db.query('UPDATE users SET points=points+10 WHERE id=$1', [req.user.id]);
      res.status(201).json({ id: rows[0].id, pointsAdded: consent ? 10 : 0 });
    } catch (error) {
      if (blobName) {
        try { await container.deleteBlob(blobName); } catch { /* best-effort cleanup */ }
      }
      next(error);
    }
  }
);

app.get('/api/images', auth, requireProfile, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, crop, disease, confidence, research_consent, created_at
       FROM images WHERE user_id=$1 ORDER BY created_at DESC, id DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (error) { next(error); }
});

app.get('/api/images/:id', auth, requireProfile, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT blob_name, kem_ct, iv FROM images WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.id]
    );
    const record = rows[0];
    if (!record) return res.sendStatus(404);

    const encrypted = await container.getBlockBlobClient(record.blob_name).downloadToBuffer();
    const sharedSecret = ml_kem768.decapsulate(Buffer.from(record.kem_ct, 'base64'), pqSecret);
    const decipher = createDecipheriv('aes-256-gcm', sharedSecret, Buffer.from(record.iv, 'base64'));
    decipher.setAuthTag(encrypted.subarray(encrypted.length - 16));
    const image = Buffer.concat([
      decipher.update(encrypted.subarray(0, encrypted.length - 16)),
      decipher.final()
    ]);
    res.type('application/octet-stream').send(image);
  } catch (error) { next(error); }
});

app.delete('/api/images/:id/consent', auth, requireProfile, async (req, res, next) => {
  try {
    await db.query(
      `UPDATE images SET research_consent=false, consent_withdrawn_at=now()
       WHERE id=$1 AND user_id=$2`,
      [req.params.id, req.user.id]
    );
    res.sendStatus(204);
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  console.error('API request failed:', error.message);
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'payload_too_large' });
  res.status(500).json({ error: 'internal_server_error' });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, '0.0.0.0', () => console.log(`API listening on port ${port}`));
