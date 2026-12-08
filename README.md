# زرعتي (Phetonex)

## Requirements
- Docker Desktop with the WSL 2 backend (recommended), or Docker Engine + Compose.
- A Firebase project with Phone Authentication enabled.
- A Firebase Admin service-account JSON file.
- A trained TensorFlow/Keras model converted to TensorFlow.js format (optional while developing the rest of the app).

## Docker setup (Windows PowerShell)

1. Copy `.env.example` to `.env` and fill in the values. Do not add quotes around the Azurite connection string. Its BlobEndpoint hostname must be `azurite`, not `localhost`.
2. Put your Firebase Admin service-account JSON at `secrets/firebase.json`. Never commit or share this file.
3. Generate the ML-KEM key pair:

   ```powershell
   docker compose build api
   docker compose run --rm api npm run keys
   ```

   Copy both printed `PQ_PUBLIC_KEY` and `PQ_SECRET_KEY` values into the root `.env` file. Keep the secret key private and back it up securely; losing it makes previously encrypted images unreadable.
4. Validate the Compose configuration and start the services:

   ```powershell
   docker compose config
   docker compose up --build -d
   docker compose ps
   docker compose logs -f api
   ```
5. Open <http://localhost:8080>.

## Rebuild after code or environment changes

```powershell
docker compose up --build -d
```

To rebuild only the frontend:

```powershell
docker compose build web
docker compose up -d web
```

To rebuild only the API:

```powershell
docker compose build api
docker compose up -d api
```

## Reset local database and blob data

**Warning: this permanently deletes the local PostgreSQL and Azurite volumes.**

```powershell
docker compose down -v
docker compose up --build -d
```

## Local development without Docker

- Start PostgreSQL and Azurite locally.
- Configure `backend/.env` using `backend/.env.example` and place the Firebase Admin JSON at `secrets/firebase.json`.
- Run `cd backend; npm install; npm start`.
- Configure `frontend/.env` with the four Firebase web config values, then run `cd frontend; npm install; npm run dev`.

## TensorFlow.js model

The model is not included in this repository. Convert your trained Keras model and put the generated files under `frontend/public/model/`:

```bash
tensorflowjs_converter --input_format=keras model.h5 frontend/public/model
```

Update `frontend/public/model/labels.json`, `SIZE`, and preprocessing in `frontend/src/lib/model.js` to match the model used for training. Until `model.json` and its weight files are present, image diagnosis will show the model-not-installed message.

## Security notes

- Never commit `.env`, `backend/.env`, `secrets/firebase.json`, or generated private keys.
- The Firebase web config is intended for the browser; secure Firebase access with Firebase Authentication and appropriate Firebase project restrictions.
- Rotate any credentials that were included in a shared archive.
