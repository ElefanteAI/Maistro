# Deployment Guide

## Prerequisites

- **Node.js** ≥ 18
- **npm** (included with Node.js)
- One of:
  - xAI API key (for Grok models) — [platform.x.ai](https://platform.x.ai)
  - Ollama running locally (for offline/free use) — [ollama.com](https://ollama.com)

---

## Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `XAI_API_KEY` | Yes (if using xai) | — | Your xAI / Grok API key |
| `XAI_MODEL` | No | `grok-4-1-fast-reasoning` | xAI model identifier |
| `XAI_BASE_URL` | No | `https://api.x.ai/v1` | xAI API endpoint |
| `OLLAMA_BASE_URL` | No | `http://127.0.0.1:11434` | Ollama server URL |
| `OLLAMA_MODEL` | No | `qwen3.5:9b` | Ollama model name |
| `DEFAULT_PROVIDER` | No | `xai` | `xai` or `ollama` |
| `PORT` | No | `3001` | Server port |

---

## Installation & Running

```bash
# Install dependencies
npm install

# Start in production mode
npm start

# Start in development mode (auto-restart on changes)
npm run dev
```

Open `http://localhost:3001` in your browser.

### Verifying the Server

```bash
# Health check
curl http://localhost:3001/api/health

# List all cartridges
curl http://localhost:3001/api/cartridges

# Check active provider
curl http://localhost:3001/api/provider
```

---

## Using Ollama (Local / Offline)

1. Install Ollama from [ollama.com](https://ollama.com)
2. Pull a model: `ollama pull qwen3.5:9b`
3. Set `DEFAULT_PROVIDER=ollama` in `.env`
4. Start the server — it will connect to Ollama automatically

Switch providers at runtime:

```bash
curl -X POST http://localhost:3001/api/provider \
  -H "Content-Type: application/json" \
  -d '{"provider": "ollama"}'
```

---

## Adding Content

### New question in an existing level

1. Create a JSON file in `data/cartridges/sec3/` or `data/cartridges/sec4/`
2. Follow the naming convention: `s3qNN_slug.json` (Sec 3) or `qNN_slug.json` (Sec 4)
3. Follow the V5.0 cartridge schema — see [cartridge-schema.md](cartridge-schema.md)
4. Add the diagram SVG in the `diagram` field (or use `source_image`)
5. Restart the server — new cartridges are loaded on startup

### New level (e.g., Secondary 5)

1. Create `data/cartridges/sec5/`
2. Add cartridge JSON files to the new folder
3. The server auto-discovers level folders (any `data/cartridges/*/` directory)
4. The frontend level dropdown updates automatically via the API

---

## Production Recommendations

MAESTRO is a teaching tool, not a production SaaS. If deploying beyond localhost:

| Concern | Recommendation |
|---------|---------------|
| **HTTPS** | Always run behind a reverse proxy (nginx, Caddy) with TLS |
| **Rate limiting** | Add `express-rate-limit` — tutoring sessions are ~1 req/30s, so 10 req/min is generous |
| **CORS** | Restrict `Access-Control-Allow-Origin` to your domain (currently `*`) |
| **Session expiry** | Sessions are in-memory with no TTL — add cleanup for idle sessions |
| **Request size** | Express default is 100KB — sufficient for chat messages |
| **Authentication** | No auth system exists — add one if exposing to the internet |
| **Content filtering** | The LLM system prompt constrains output, but user input is not sanitized beyond what the LLM ignores |
| **Process manager** | Use PM2 or systemd for automatic restarts |
| **Reverse proxy** | nginx or Caddy in front for SSL termination, static file caching |

---

## Known Limitations

### Technical

| Limitation | Impact |
|------------|--------|
| In-memory sessions | Sessions lost on server restart; no persistence layer |
| No authentication | Anyone with the URL can use the tutor |
| No streaming | Responses arrive as complete blocks, not token-by-token |
| 30-message cap | Long sessions are truncated in the LLM context window |
| Single-process | No horizontal scaling; one Node.js process |

### Pedagogical

| Limitation | Impact |
|------------|--------|
| Fixed question bank | 47 questions; no dynamic generation |
| No adaptive difficulty | Cannot adjust difficulty based on student performance |
| LLM reliability | May occasionally hallucinate despite guardrails |
| Text-only interaction | No handwriting recognition, no voice, no equation editor |
| No progress tracking | No persistent student profiles or cross-session analytics |

### Content

| Limitation | Impact |
|------------|--------|
| SVG fidelity | Handcrafted SVGs may not pixel-match source PDFs |
| Quebec CST only | Content is specific to Quebec Secondary 3–4 CST math exams |
| French math conventions | Some notation follows Quebec French conventions |

---

## Cost Estimates (xAI Grok)

These are approximate costs at current xAI pricing:

| Scope | Estimate |
|-------|----------|
| Per turn (student message + tutor response) | $0.002 – $0.005 |
| Per session (one question, ~10 turns) | $0.01 – $0.10 |
| Full exam prep (47 questions × 1 session each) | $0.80 – $2.00 |
| Student simulator (1 persona × 47 cartridges) | $2.00 – $5.00 |

Ollama is free (runs locally) but requires a machine with ≥16 GB RAM for 9B-parameter models.
