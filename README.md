# ShareKaro

ShareKaro is a bilingual English/Hindi platform for students and neighbors to lend and borrow useful items. Borrowers request dates, the owner approves, and the app calculates rent, the platform fee, and the refundable deposit on the server.

## What is included

- React, Vite, Tailwind, responsive layouts, light/dark mode, EN/हिन्दी toggle, Leaflet maps, charts, and category placeholders.
- Express API with JWT authentication, email OTP flows, validation, rate limiting, Swagger docs, and MySQL persistence.
- Listings with compressed WebP images in MySQL, PIN lookup, approximate maps, search, availability checks, requests, reviews, reports, and blocking.
- Razorpay checkout or manual UPI QR, receipts, return/refund handling, payment history, earnings summary, and admin review tools.
- Python 3.11 Flask AI service for image suggestions, Hinglish search ranking, and recommendations. Node routes continue with database fallbacks if AI is offline.
- Docker Compose for local MySQL and Adminer, VS Code settings/tasks, and GitHub Actions CI.

## Requirements

- Node.js 20.9 or newer and npm.
- Python 3.11 or 3.12 locally (the AI service setup checks the version; Render uses the included Python 3.11 runtime file).
- Docker Desktop for the easiest local MySQL setup, or a MySQL 8 compatible database.

## Run locally on Windows, macOS, or Linux

Open the project folder in VS Code, then use a terminal at the repository root.

1. Create local environment files (PowerShell):

   ```powershell
   Copy-Item backend/.env.example backend/.env
   Copy-Item frontend/.env.example frontend/.env
   Copy-Item ai-service/.env.example ai-service/.env
   ```

   On macOS/Linux, use `cp backend/.env.example backend/.env` and the equivalent commands for `frontend` and `ai-service`.

2. Start MySQL and Adminer:

   ```powershell
   docker compose up -d mysql adminer
   ```

   Adminer is at `http://localhost:8080`. Use server `mysql`, user `sharekaro`, password `sharekaro_local`, and database `sharekaro`.

3. Install JavaScript packages, create the AI virtual environment, install its packages, and download the small ONNX image model:

   ```powershell
   npm run install:all
   ```

   The download needs internet access and is only about 14 MB. For an offline setup, the app still runs; image categorization returns its documented `Others` fallback.

4. Create the tables and insert sample accounts/items:

   ```powershell
   npm run setup-db
   npm run seed
   ```

5. Start the frontend, API, and AI service together:

   ```powershell
   npm run dev
   ```

   Open `http://localhost:5173`. API docs are at `http://localhost:5000/api/docs`; health is at `http://localhost:5000/api/health`.

### Demo accounts and email OTP

Seeded accounts use password `Pass@123`. Admin: `admin@sharekaro.in`. Other sample accounts and listings are in `backend/database/seed.js`. Seed users are already verified. For new local registrations, the OTP is printed in the backend terminal if `BREVO_API_KEY` is blank. Use real Brevo sender details for deployed email.

### Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start frontend, backend, and AI service |
| `npm run dev:frontend` | Start only Vite |
| `npm run dev:backend` | Start only the Express API |
| `npm run dev:ai` | Start only Flask |
| `npm run setup:ai` | Set up Python 3.11 packages and image model |
| `npm run setup-db` | Apply the idempotent MySQL schema |
| `npm run seed` | Insert/update demo data |
| `npm run lint` | Check frontend code |
| `npm run build` | Build frontend for deployment |
| `npm run package:zip` | Create `sharekaro.zip`, excluding secrets and local dependencies |

If the local database is already running on another port, update `DB_HOST`, `DB_PORT`, and credentials in `backend/.env`. `DB_SSL=true` enables TLS for cloud MySQL. Never commit `.env` files or real credentials.

## Payment modes

The backend `.env` uses `PAYMENT_MODE=razorpay` by default. Enter Razorpay **test** keys in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`; test payments do not transfer real money. Razorpay test examples: UPI `success@razorpay`, or card `4111 1111 1111 1111`, any future expiry date, and any CVV. Configure `RAZORPAY_WEBHOOK_SECRET` only if a webhook is set up.

For a gateway-free demonstration, use `PAYMENT_MODE=upi_qr` and set `UPI_VPA`. Borrowers submit a UPI transaction reference; the owner/admin must manually verify it. This is not automatic payment verification. Earnings in this project are a summary, and admin payout marking is simulated; the app does not send real owner payouts.

## Deploy the project

Use the same GitHub repository for Render and Vercel. Deployment accounts, a MySQL-compatible cloud database, and secret values must be created by you; this repo does not include external account credentials.

### 1. Prepare a cloud database

Create a MySQL-compatible database on a provider such as Aiven or TiDB Cloud. Copy its host, port, database name, username, and password. On your computer, set these in `backend/.env` and set `DB_SSL=true` if required by the provider. From the project root run:

```powershell
npm run setup-db
npm run seed
```

This initializes the hosted database and demo data. Keep `.env` local.

### 2. Prepare service credentials

- For Razorpay, use test keys first and set `PAYMENT_MODE=razorpay`; for manual QR, set `PAYMENT_MODE=upi_qr` and `UPI_VPA`.
- For email, verify a sender with Brevo and copy its REST API key into `BREVO_API_KEY`; set `EMAIL_FROM` to that sender.
- Set a unique, random `JWT_SECRET` of at least 32 characters.
- Set `NOMINATIM_USER_AGENT` to a real app name and contact address. The geocoder caches lookups and spaces calls to respect the public service limit.

### 3. Push to GitHub

In VS Code, open **Source Control** → **Initialize Repository**, review the changed files, enter a commit message, choose **Commit**, then choose **Publish to GitHub**. Check that `.env` is ignored before publishing.

Terminal alternative, from the project root:

```text
git init
git add .
git commit -m "ShareKaro initial commit"
git branch -M main
git remote add origin <your GitHub repository URL>
git push -u origin main
```

For later updates, review changes in Source Control, commit, and push. GitHub Actions runs frontend lint/build and Python syntax checks on pushes and pull requests.

### 4. Deploy the backend on Render

Create a **Web Service** from the repository:

- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`
- Add backend environment values listed below. Set `CLIENT_URL` to your Vercel URL and `AI_SERVICE_URL` to the AI service URL after step 5.
- The database must be reachable from Render; enable `DB_SSL` when the provider requires TLS.

The backend listens on Render's `PORT` and `0.0.0.0`. Its health check URL is `/api/health`.

### 5. Deploy the AI service on Render

Create another **Web Service** from the same repository:

- Root directory: `ai-service`
- Runtime: Python 3.11
- Build command: `pip install -r requirements.txt && python download_model.py`
- Start command: `gunicorn app:app --bind 0.0.0.0:$PORT --timeout 120`

Copy its service URL into backend `AI_SERVICE_URL`, then redeploy the backend. AI calls use a 10-second timeout and the API has database fallbacks while the free service wakes up.

### 6. Deploy the frontend on Vercel

Import the GitHub repository into Vercel:

- Root directory: `frontend`
- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `VITE_API_URL=https://<your-backend>.onrender.com/api`

After deployment, copy the Vercel site URL into backend `CLIENT_URL` (include `http://localhost:5173` too if you still use local development), then redeploy the backend. The included `frontend/vercel.json` serves the React app for deep links and browser refreshes.

### Backend environment variables

Copy `backend/.env.example` and set these in Render. Keep keys private.

| Variable | Purpose |
| --- | --- |
| `PORT`, `NODE_ENV` | Render supplies `PORT`; set `NODE_ENV=production` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` | Cloud MySQL connection |
| `JWT_SECRET` | Private signing secret, 32+ random characters |
| `CLIENT_URL` | Comma-separated Vercel and local development origins |
| `AI_SERVICE_URL` | Render AI service base URL, without `/api` |
| `PAYMENT_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Payment mode and optional Razorpay credentials |
| `PLATFORM_FEE_PERCENT`, `UPI_VPA` | Platform fee and manual UPI destination |
| `BREVO_API_KEY`, `EMAIL_FROM` | Email sender configuration |
| `GOOGLE_CLIENT_ID`, `LIBRETRANSLATE_URL` | Optional integrations; leave blank to hide/skip |
| `NOMINATIM_USER_AGENT` | Identifying user-agent for OSM geocoding |

Run the final walkthrough: register and verify, log in, refresh a protected URL, switch language, add a photo listing, search `calculator chahiye 2 din ke liye`, request dates, accept the request from the owner account, pay in test mode (or submit a manual UPI reference), view the receipt, mark the item returned, and inspect the refund state. The demo admin is `admin@sharekaro.in` / `Pass@123`.

## Common issues

| Problem | Check |
| --- | --- |
| CORS error | `CLIENT_URL` must exactly include the Vercel origin (scheme and hostname), then redeploy backend. |
| Refresh on a nested page shows 404 | Confirm the Vercel project root is `frontend` and `frontend/vercel.json` is present. |
| Database connection or SSL error | Confirm cloud host/port/name/credentials, network access, and provider-specific `DB_SSL=true`. |
| Render service takes a while to respond | Free services can sleep; wait for startup. The UI retries one cold-start request. |
| Blank Vercel page or API errors | Set `VITE_API_URL` to the backend URL ending in `/api`, then trigger a new frontend deployment. |
| OTP email does not arrive | SMTP is not used. Set a valid Brevo API key and verified sender; locally, read the backend terminal. |
| Razorpay signature mismatch | Use the matching test key pair on the frontend/backend and don't mix test/live credentials. |
| Checkout does not open | Check the browser network connection and Razorpay keys, or switch to `upi_qr`. |
| Nominatim returns 429 | Avoid repeated lookups; keep the provided cache and one-request-per-second throttle. PIN and manual city entry still work. |
| Image upload fails | Use an image under 5 MB and confirm MySQL allows `MEDIUMBLOB` values. |
| `Module not found` or missing command | Run `npm run install:all` from the project root; check Node 18+ and Python 3.11. |

## AI evaluation and college viva notes

The evaluation helpers in `ai-service/evaluation/` cover query precision@5, recommendation precision, and image classification on a local image folder. Run them from the project root after `npm run setup:ai`:

```powershell
python ai-service/evaluation/search_eval.py
python ai-service/evaluation/recommendation_eval.py
python ai-service/evaluation/image_eval.py <path-to-about-30-sample-images>
```

The included search fixture has about 15 natural-language queries. For the image check, collect roughly 30 representative images and ground-truth labels yourself; the repository does not claim measured accuracy without that labeled set. The classifier uses MobileNetV2 ONNX and CPU inference, so it stays lighter than a full TensorFlow/PyTorch installation. Semantic search uses TF-IDF/cosine similarity, synonym expansion, and simple intent extraction; recommendations use content features from recent searches and borrow history.

## Project layout

```text
sharekaro/
├── .github/workflows/ci.yml
├── .vscode/                 # recommended extensions, tasks, debug config
├── ai-service/              # Flask AI service, data, and evaluation scripts
├── backend/                 # Express API, MySQL schema/seed, routes
├── frontend/                # React/Vite app, translations, data, assets
├── scripts/                 # Windows-friendly AI setup/start and ZIP builder
├── docker-compose.yml
├── package.json
└── README.md
```
