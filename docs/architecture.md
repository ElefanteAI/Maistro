# Architecture

## System Overview

MAESTRO is a single-server Node.js application with a vanilla HTML frontend. All tutoring logic, concept evaluation, LLM orchestration, and content serving happen in `server.js`. The frontend is a single `index.html` file with no build step.

```
Browser (SPA)              Express.js (server.js)          LLM Provider
├─ Question picker    →    GET  /api/cartridges
├─ Cartridge detail   →    GET  /api/cartridge/:id  (safe subset)
├─ Health check       →    GET  /api/health
├─ Start session      →    POST /api/start              →  intro (temp 0.6)
├─ Chat               →    POST /api/chat               →  tutoring (temp 0.4)
├─ Reset session      →    POST /api/reset/:id
├─ Provider switch    →    GET/POST /api/provider
├─ Diagram (SVG)      ←    cart.diagram.svg (inline)
├─ Diagram (IMG)      ←    /images/:file (static)
└─ Concept tracker    ←    concept_states (rebuilt per-turn)
```

## Data Flow

**Cartridge JSON is the single source of truth.** Everything derives from it:

```
data/cartridges/{sec3,sec4}/*.json
        │
        ├──→ Server loads at startup (loadCartridges()) → cached in memory
        ├──→ /api/cartridge/:id strips sensitive fields → browser gets safe subset
        ├──→ /api/start builds system prompt → LLM generates opening
        ├──→ /api/chat rebuilds prompt per-turn with live concept states → LLM tutors
        └──→ data/diagrams/ contains extracted SVG copies (synced FROM cartridges, never reverse)
```

The server auto-discovers level subdirectories under `data/cartridges/` and tags each cartridge with `_level`. Adding a new level (e.g., `sec5/`) requires only creating a folder and dropping valid JSON files in it.

## LLM Providers

Both providers use the `openai` npm package with different `baseURL` values. The active provider is stored in memory and switchable at runtime via `/api/provider`.

| Provider | Model | Temperature | Max Tokens | Use Case |
|----------|-------|-------------|------------|----------|
| **xAI Grok** | `grok-4-1-fast-reasoning` | 0.4 (chat) / 0.6 (start) | 1500 / 300 | Production tutoring |
| **Ollama** | `qwen3.5:9b` (configurable) | Same | Same | Local dev, offline, free |

### Circuit Breaker

After 3 consecutive xAI API failures (`grokFailCount >= 3`), the server sets `grokDisabled = true`. All subsequent requests fall back to local rule-based responses via `buildLocalTutorReply()` until the provider is explicitly switched back via `/api/provider`.

### Thinking Token Cleanup

Some models (Qwen3 via Ollama) emit `<think>...</think>` blocks. The server strips these with regex before any downstream processing:

```js
response.replace(/<think>[\s\S]*?<\/think>\s*/g, '').trim()
```

## Session Management

- **Storage**: In-memory `Map` keyed by `${sessionId}:${cartridgeId}`
- **History cap**: 30 messages (sliding window)
- **Lifecycle**: Ephemeral — lost on server restart by design (privacy, no database)
- **Start**: `POST /api/start` deletes and recreates the session
- **Reset**: `POST /api/reset/:id` deletes the session
- **Completion**: After all concepts LIT + reflection questions answered, `session_complete: true` is returned

Sessions are intentionally not persisted. This is a privacy feature — no student data survives a server restart.

## Key Files

| File | Lines | Purpose |
|------|-------|---------|
| `server.js` | ~725 | Express backend — cartridge loader, dual LLM, concept engine, session store, prompt builder |
| `public/index.html` | ~840 | Frontend SPA — 3-column layout, diagram/chat/concept rendering |
| `data/cartridges/{level}/*.json` | 47 files | Cartridge JSONs — sole source of truth |
| `data/diagrams/{level}/` | 94 SVGs | Extracted copies (2 naming styles each) |
| `data/images/{level}/` | 57 files | Source exam images (PNG/JPEG/GIF/WDP) |
| `student-engine/simulator.js` | ~370 | LLM-driven student simulation |
| `student-engine/personas.js` | ~280 | 3 student persona definitions |
| `student-engine/run.js` | ~160 | CLI runner for simulations |

## Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `express` | ^4.21.2 | HTTP server framework |
| `cors` | ^2.8.5 | Cross-origin resource sharing |
| `dotenv` | ^16.4.7 | Environment variable loading from `.env` |
| `openai` | ^4.78.1 | OpenAI-compatible API client (xAI and Ollama) |

Zero frontend dependencies. Zero build tools. Zero database.
