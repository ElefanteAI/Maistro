# Frontend

The frontend is a single `public/index.html` file — zero build tools, zero framework dependencies, vanilla HTML/CSS/JS. It uses KaTeX (CDN) for math rendering.

## Layout

Three-column CSS grid: `320px | 1fr | 320px`

```
┌──────────────┬──────────────────────────────────────┬──────────────────┐
│  COL 1       │  COL 2 — Main Panel                  │  COL 3           │
│  Question    │                                      │  Concept Engine  │
│  Bank        │  ┌──────────────────────────────┐    │                  │
│              │  │  Hero: MAESTRO + progress     │    │  ⬜ understands  │
│  Sec 3 (20) │  ├──────────────────────────────┤    │     goal         │
│  Sec 4 (27) │  │  Diagram (SVG / Image)       │    │  🔶 finds_slope  │
│              │  ├──────────────────────────────┤    │  ⬜ finds_rule   │
│  Click to    │  │  Problem (verbatim text)     │    │  ⬜ computes     │
│  load        │  ├──────────────────────────────┤    │     cost         │
│              │  │  Conversation (chat)         │    │  ⬜ identifies   │
│              │  │  [Gold tips → Tutor → Student]│    │     answer      │
│              │  │  [Input field + Send/Restart] │    │                  │
│              │  └──────────────────────────────┘    │                  │
└──────────────┴──────────────────────────────────────┴──────────────────┘
```

### Responsive Breakpoints
- **< 1180px**: Single column, sidebars lose `position: sticky`
- **< 760px**: Full-width cards, stacked composer (textarea above buttons)

## Audience Separation

The UI serves two audiences simultaneously. In a student-facing deployment, developer-only elements should be hidden.

| Section | Audience | Purpose |
|---------|----------|---------|
| **Question Bank** (left sidebar) | Developer | Browse all 47 cartridges for testing |
| **Provider selector** | Developer | Switch Grok ↔ Ollama at runtime |
| **Mode chip** | Developer | Shows active model name |
| **Server chip** | Developer | Confirms cartridge count |
| **Progress chip** | Both | "Progress: 3 / 6" — concept mastery count |
| **Diagram** | Student | Visual reference material for the problem |
| **Problem text** | Student | Verbatim exam question |
| **Conversation** | Student | Socratic tutoring dialogue |
| **Concept Engine** (right sidebar) | Developer | Live DAG state visualization |

**Student-facing surface**: Progress chip + Diagram + Problem + Conversation only.

## Main Panel Cards

### Card 1: Hero Banner
- "MAESTRO" branding with tagline
- Active cartridge subtitle (e.g., "S3Q17 · linear_relations") — developer context
- Provider selector dropdown — developer tool
- Mode/Server/Progress chips

### Card 2: Diagram
- Renders inline SVG (`innerHTML`) or `<img>` for source images
- Warm paper container (`#faf8f4`) with dashed border
- Hidden entirely when `diagram_visible: false`
- Title shows question ID, never the question_title (to avoid answer hints)

### Card 3: Problem
- Gold topic badge from `concept_tag` (uppercase pill)
- Problem text in serif font, `white-space: pre-wrap`, 16px
- Read-only — no coaching, no tips, no rewording

### Card 4: Conversation
- **Gold tip bubbles**: Concept tag + formulas + study tip (rendered before tutor's first message)
- **Tutor messages**: Teal background
- **Student messages**: Red background
- **Celebration**: Gold bubble with checkmark when all concepts LIT
- **Next Question button**: Green button after `session_complete`, links to next cartridge
- **Thinking indicators**: "⏳ Starting session..." / "⏳ Thinking..." during LLM calls
- **Input**: Textarea (Enter sends, Shift+Enter newline) + Send (red) + Restart (teal) buttons

### Message Rendering
Text is HTML-escaped, then:
- `**bold**` → `<strong>`
- Numbered lists formatted
- Newlines → `<br>`
- KaTeX processes math expressions

No raw HTML injection — all content is sanitized.

## Design Language

Warm academic aesthetic with Georgia serif typography:

| Element | Value |
|---------|-------|
| **Background** | Radial gradients (red top-left, teal top-right) over warm paper `#f3efe6` |
| **Panels** | Frosted glass: `backdrop-filter: blur(10px)`, sepia shadows |
| **Accent red** | `#b64828` |
| **Teal** | `#1a6b62` |
| **Gold** | `#d2a73b` |
| **Muted sage** | `#5a6660` |
| **Border radius** | 24px panels, 18px inner elements, 999px pills/chips |
| **Font** | Georgia, serif throughout |

## Session Flow in UI

1. User clicks a question in the Question Bank
2. Frontend calls `GET /api/cartridge/:id` → renders diagram + problem + concept tracker
3. Frontend calls `POST /api/start` → renders gold tip bubbles + tutor opening in chat
4. User types message → `POST /api/chat` → tutor response rendered, concept states updated
5. When `all_lit: true` → celebration bubble shown
6. When `session_complete: true` → Next Question button appears
7. Restart button resets session (new `sessionId`), reloads same cartridge
