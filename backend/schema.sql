CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  firebase_uid TEXT UNIQUE NOT NULL,
  phone TEXT,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'farmer' CHECK (role IN ('farmer','engineer','researcher')),
  points INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS images (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  blob_name TEXT NOT NULL,
  kem_ct TEXT NOT NULL,          -- ML-KEM ciphertext (base64)
  iv TEXT NOT NULL,              -- AES-GCM IV (base64)
  crop TEXT, disease TEXT, confidence REAL,
  research_consent BOOLEAN NOT NULL DEFAULT false,
  consent_withdrawn_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);
