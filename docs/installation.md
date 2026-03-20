# Installation Guide

**Audience**: This guide is written for someone comfortable with a terminal but not necessarily a software developer. Follow these steps and you will have MAESTRO running locally in about 10 minutes.

---

## What You Need

| Requirement | Why | Notes |
|---|---|---|
| **Node.js v18 or later** | Runs the MAESTRO server | Free — see below |
| **A terminal** | To run commands | Built into every OS |
| **An API key or Ollama** | Powers the AI tutor | Pick one — both options below |

### Check if Node.js is already installed

```bash
node --version
```

If you see something like `v20.11.0` → you're set. Otherwise, download the **LTS version** from [nodejs.org](https://nodejs.org) and install it.

---

## Step 1 — Get the Code

```bash
git clone https://github.com/ElefanteAI/Maistro.git
cd Maistro
```

If you don't use git, download the ZIP from the repository page and unzip it. Then open a terminal in that folder.

---

## Step 2 — Install Dependencies

MAESTRO has exactly 4 dependencies. Run:

```bash
npm install
```

A `node_modules/` folder will appear. That's all there is to it.

---

## Step 3 — Configure Your AI Provider

MAESTRO supports two AI providers. **Pick one** based on your situation:

---

### Option A — xAI Grok *(Cloud, recommended for best quality)*

1. Go to [console.x.ai](https://console.x.ai) and create an account
2. Generate an API key from the dashboard
3. In the project folder, create your `.env` file:

```bash
cp .env.example .env
```

4. Open `.env` in any text editor and add your key:

```bash
XAI_API_KEY=xai-your-key-here
DEFAULT_PROVIDER=xai
```

That's all you need. The model name, base URL, and all other settings have sensible defaults.

**Cost**: A full tutoring session costs roughly $0.01–$0.10 depending on length. Testing all 47 questions end-to-end typically runs $0.80–$2.00 total.

---

### Option B — Ollama *(Local, free, works offline)*

Ollama runs AI models entirely on your computer — no internet required after setup, no API key, no cost.

**1. Install Ollama**

Download from [ollama.com](https://ollama.com) and follow the installer for your OS (Mac, Windows, Linux all supported).

**2. Pull the recommended model**

```bash
ollama pull qwen3.5:9b
```

This downloads about 6 GB. It only happens once.

**3. Make sure Ollama is running**

On most systems Ollama starts automatically after installation. If not:

```bash
ollama serve
```

Ollama listens on `http://127.0.0.1:11434` by default.

**4. Configure `.env`**

```bash
cp .env.example .env
```

Open `.env` and set:

```bash
DEFAULT_PROVIDER=ollama
OLLAMA_MODEL=qwen3.5:9b
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

**A note on quality**: `qwen3.5:9b` is a capable model that works well for tutoring. Response quality is slightly lower than Grok but perfectly usable for testing. Speed depends on your hardware.

---

## Step 4 — Start MAESTRO

```bash
npm start
```

You should see:

```
MAESTRO V6 running on port 3001
Loaded 47 cartridges (20 sec3, 27 sec4)
Provider: xai / grok-4-1-fast-reasoning
```

Open your browser and go to: **http://localhost:3001**

---

## Using MAESTRO for the First Time

When the app opens you'll see three columns:

| Column | What's here |
|---|---|
| **Left** | Question bank — Sec 3 and Sec 4 tabs, 47 questions total |
| **Center** | The tutoring area — diagram, problem text, conversation |
| **Right** | Concept tracker — what the student has understood so far |

**To start a tutoring session:**

1. Click any question in the left column
2. MAESTRO introduces the problem and asks an opening question
3. Type a student response in the chat box and press **Send**
4. Watch the concept tracker on the right — nodes turn green as understanding is demonstrated

**Switching AI provider**: Use the dropdown at the top of the screen to toggle between xAI Grok and Ollama at any time, without restarting.

---

## Development Mode

If you're making changes and want the server to restart automatically on file saves:

```bash
npm run dev
```

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| "Port 3001 already in use" | Another process is running | `lsof -ti :3001 \| xargs kill -9` |
| "LLM unavailable" badge in the UI | API key missing/wrong, or Ollama not running | Check `.env` or run `ollama serve` |
| Cartridges not loading on startup | JSON syntax error in a cartridge file | Check the terminal output — it names the file |
| Blank diagram panel | Formula-mode question — this is intentional | These questions have no diagram; the equation is in the problem text |
| Tutor gives the same generic response | Circuit breaker triggered (3 API failures) | Switch provider in the UI dropdown, then switch back to reset |

---

## Environment Variables Reference

All variables go in the `.env` file at the project root. Only set what you need.

| Variable | Default | Required | Description |
|---|---|:---:|---|
| `XAI_API_KEY` | — | If using xAI | Your xAI Grok API key |
| `XAI_MODEL` | `grok-4-1-fast-reasoning` | No | Grok model name |
| `XAI_BASE_URL` | `https://api.x.ai/v1` | No | xAI API endpoint |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | No | Local Ollama endpoint |
| `OLLAMA_MODEL` | `qwen3.5:9b` | No | Ollama model to use |
| `DEFAULT_PROVIDER` | `xai` | No | `xai` or `ollama` |
| `PORT` | `3001` | No | HTTP port for the server |

---

## Production Hardening

If you plan to expose MAESTRO beyond your local machine:

| Concern | Action |
|---|---|
| HTTPS | Put a reverse proxy (nginx or Caddy) in front with TLS |
| Rate limiting | Add `express-rate-limit` — 10 req/min per IP is generous |
| CORS | Restrict `Access-Control-Allow-Origin` to your domain |
| Authentication | None exists by default — add if exposing to the internet |
| Process manager | Use PM2 or systemd to keep the server alive |

MAESTRO stores no student data — sessions are in-memory and lost on restart. There is nothing to protect from a data-persistence standpoint.
