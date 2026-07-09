# VAST Challenge — MC1 (Multi-Agent Crisis)

Interactive visualization of the communication between LLM agents during a
corporate crisis (VAST Challenge, Mini-Challenge 1). The project has two parts:

- **`server/`** — **FastAPI** API that reads the data from `infra/` and exposes
  the `/api/visualization` endpoint.
- **`client/`** — **SvelteKit + D3 + TailwindCSS** interface that consumes the API.
- **`infra/`** — Source data (`MC1_final_00.json`) and dataset documentation.
- **`experiments/`** — Exploratory data analysis (EDA) notebooks.

---

## Prerequisites

| Tool        | Recommended version |
|-------------|---------------------|
| Conda       | Miniconda / Anaconda |
| Python      | 3.12+ (via Conda)   |
| Node.js     | 20+ (with `npm`)    |
| Make        | optional            |

---

## 1. Clone the repository

```bash
git clone https://github.com/LuisSante/IEEE-VAST1
cd vast
```

> The data file `infra/MC1_final_00.json` must be present; the backend reads it
> from that path on startup.

---

## 2. Backend (FastAPI)

```bash
cd server

# Create and activate a Conda environment
conda create -n vast python=3.12 -y
conda activate vast

# Install dependencies
pip install -r requirements.txt

# Start the server on port 8300
python -m uvicorn main:app --reload --port 8300
```

The API becomes available at:

- <http://127.0.0.1:8300> — root
- <http://127.0.0.1:8300/docs> — interactive documentation (Swagger)
- <http://127.0.0.1:8300/api/visualization> — data consumed by the frontend

---

## 3. Frontend (SvelteKit)

In **another terminal** (keep the backend running):

```bash
cd client

# Install dependencies
npm install

# Start the dev server on port 5173
npm run dev -- --open --port 5173
```

The app opens at <http://localhost:5173>.

> The frontend proxies `/api` requests to `http://127.0.0.1:8300` (configured in
> `client/vite.config.ts`), so **the backend must be running** before you load
> the page. If you see a loading error, make sure the backend is up on port 8300.

---

## Make shortcuts

From the project root:

```bash
make setup       # Install backend and frontend dependencies
make backend     # Start FastAPI on port 8300
make frontend    # Start SvelteKit on port 5173
```

> `make backend` and `make frontend` must run in separate terminals.
> `make setup` installs the Python dependencies into the active interpreter, so
> activate the Conda environment (`conda activate vast`) first.

---

## Port summary

| Service   | Port   | URL                       |
|-----------|--------|---------------------------|
| Backend   | 8300   | http://127.0.0.1:8300     |
| Frontend  | 5173   | http://localhost:5173     |

---

## Project structure

```
vast/
├── client/         # SvelteKit frontend (D3 + Tailwind)
├── server/         # FastAPI backend
│   ├── main.py     # Entry point (app = FastAPI)
│   └── app/        # Routes, services (EDA) and configuration
├── infra/          # Source data and dataset documentation
├── experiments/    # Analysis notebooks (EDA)
└── Makefile        # Setup and run shortcuts
```
