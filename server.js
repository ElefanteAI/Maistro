import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { readdir, readFile, writeFile, stat } from 'fs/promises';
import { join, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import OpenAI from 'openai';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

// Kill browser caching for all API routes and static files
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

app.use(express.static(join(__dirname, 'public'), { etag: false, lastModified: false }));
app.use('/images', express.static(join(__dirname, 'data', 'images'), { etag: false }));
app.use('/diagrams', express.static(join(__dirname, 'data', 'diagrams'), { etag: false }));

// ── LLM Providers ────────────────────────────────────────────
// Provider: xAI (Grok)
let grok = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: process.env.XAI_BASE_URL || 'https://api.x.ai/v1',
});
const GROK_MODEL = process.env.XAI_MODEL || 'grok-4-1-fast-reasoning';
let HAS_REAL_GROK_KEY = Boolean(
  process.env.XAI_API_KEY && !process.env.XAI_API_KEY.includes('placeholder')
);

// Provider: Ollama (local)
const OLLAMA_BASE = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen3.5:9b';
const ollama = new OpenAI({
  apiKey: 'ollama',           // Ollama doesn't need a real key
  baseURL: `${OLLAMA_BASE}/v1`,
});

// Active provider state (switchable at runtime)
let activeProvider = process.env.DEFAULT_PROVIDER || 'xai';  // 'xai' | 'ollama'
let grokDisabled = false;
let grokFailCount = 0;
const GROK_FAIL_THRESHOLD = 3;

function getActiveClient() {
  if (activeProvider === 'ollama') return { client: ollama, model: OLLAMA_MODEL };
  return { client: grok, model: GROK_MODEL };
}

function isLLMAvailable() {
  if (activeProvider === 'ollama') return true;  // local, always "available"
  return HAS_REAL_GROK_KEY && !grokDisabled;
}

// ── Unicode normalization for keyword matching ──────────────
// Students type ASCII ("4a8b6c-2") but cartridge keywords use Unicode ("4a⁸b⁶c⁻²")
const UNICODE_SUP = { '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'-','⁺':'+' };
const UNICODE_SUB = { '₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9','₋':'-','₊':'+' };
function normalizeUnicode(text) {
  let out = text;
  for (const [u, a] of Object.entries(UNICODE_SUP)) out = out.replaceAll(u, a);
  for (const [u, a] of Object.entries(UNICODE_SUB)) out = out.replaceAll(u, a);
  // Normalize common math symbols to ASCII equivalents
  out = out.replaceAll('\u2212', '-');   // − (unicode minus) → - (ASCII hyphen)
  out = out.replaceAll('\u2013', '-');   // – (en-dash) → -
  out = out.replaceAll('\u2014', '-');   // — (em-dash) → -
  out = out.replaceAll('\u2248', '≈');   // keep ≈ as-is (both sides use it)
  out = out.replaceAll('\u00d7', '*');   // × → *
  out = out.replaceAll('\u00f7', '/');   // ÷ → /
  return out;
}

// Strip thinking tokens (e.g. Qwen3's <think>...</think> blocks)
function cleanLLMResponse(text) {
  return text.replace(/<think>[\s\S]*?<\/think>\s*/g, '').trim();
}

// Strip concept_eval blocks from text (for non-chat responses like /api/start)
function stripConceptEval(text) {
  return text.replace(/\n*```concept_eval\n[\s\S]*?```\s*/g, '').trim();
}

// ── Cartridge cache ──────────────────────────────────────────
const CARTRIDGES_ROOT = join(__dirname, 'data', 'cartridges');
const cartridgeCache = new Map();

async function loadCartridges() {
  const levels = await readdir(CARTRIDGES_ROOT);
  for (const level of levels) {
    const levelDir = join(CARTRIDGES_ROOT, level);
    const info = await stat(levelDir);
    if (!info.isDirectory()) continue;
    const files = await readdir(levelDir);
    for (const f of files.filter(f => f.endsWith('.json'))) {
      const raw = await readFile(join(levelDir, f), 'utf-8');
      const cart = JSON.parse(raw);
      cart._level = level;  // e.g. "sec3", "sec4"
      cart.diagram = normalizeDiagram(cart);
      cartridgeCache.set(cart.question_id, cart);
    }
    console.log(`  ${level}: ${files.filter(f => f.endsWith('.json')).length} cartridges`);
  }
  console.log(`Loaded ${cartridgeCache.size} cartridges total`);
}

function escapeSvgText(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildTextDiagram(cart) {
  const lines = [cart.question_title, '', ...String(cart.problem_text || '').split('\n').slice(0, 5)];
  const textNodes = lines
    .map((line, index) => {
      const y = 38 + index * 28;
      const weight = index === 0 ? '700' : '400';
      const size = index === 0 ? '20' : '14';
      const fill = index === 0 ? '#f5d27d' : '#e7ecf3';
      return `<text x="22" y="${y}" fill="${fill}" font-size="${size}" font-family="Georgia, serif" font-weight="${weight}">${escapeSvgText(line)}</text>`;
    })
    .join('');

  return `<svg viewBox="0 0 780 240" xmlns="http://www.w3.org/2000/svg"><rect width="780" height="240" rx="16" fill="#17212a" />${textNodes}</svg>`;
}

function normalizeDiagram(cart) {
  // Diagram explicitly disabled — no fallback needed
  if (cart.diagram_visible === false) return null;

  if (cart.diagram?.svg || cart.diagram?.image_file || cart.diagram?.katex_html) {
    return cart.diagram;
  }

  return {
    type: 'text-fallback',
    description: `Fallback diagram for ${cart.question_title}`,
    svg: buildTextDiagram(cart),
  };
}

// ── Session store (in-memory) ────────────────────────────────
const sessions = new Map();

function getSession(sessionId, cartridgeId) {
  const key = `${sessionId}:${cartridgeId}`;
  if (!sessions.has(key)) {
    const cart = cartridgeCache.get(cartridgeId);
    if (!cart) return null;
    // Deep-clone concept states
    const conceptStates = {};
    for (const [id, node] of Object.entries(cart.concepts)) {
      conceptStates[id] = node.depends_on.length === 0 ? 'BLOCKED' : 'UNLIT';
    }
    sessions.set(key, {
      cartridgeId,
      conceptStates,
      history: [],
      litCount: 0,
      totalConcepts: Object.keys(cart.concepts).length,
    });
  }
  return sessions.get(key);
}

// ── Concept engine ───────────────────────────────────────────

// Smart keyword match: for very short keywords (≤2 chars), use boundary-aware matching
// to prevent false positives (e.g. keyword "a" matching inside "was").
// - Pure numeric shorts ("16", "49"): require digit boundary (not adjacent to other digits)
//   so "16" matches in "16a10b7" but NOT in "160"
// - Negative numbers ("-1", "-2"): require not preceded by digit, not followed by digit
// - Alphabetic/mixed shorts ("a", "bd", "m1"): require word boundary
function keywordMatch(msg, keyword) {
  const kw = normalizeUnicode(String(keyword).toLowerCase());
  if (kw.length === 0) return false;
  if (kw.length <= 2) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      if (/^-?\d+$/.test(kw)) {
        // Numeric (possibly negative): not preceded/followed by another digit
        return new RegExp(`(?<!\\d)${escaped}(?!\\d)`).test(msg);
      }
      return new RegExp(`\\b${escaped}\\b`).test(msg);
    } catch { return msg.includes(kw); }
  }
  return msg.includes(kw);
}

function advanceConcepts(session, studentMsg) {
  const cart = cartridgeCache.get(session.cartridgeId);
  // Normalize both the message and keywords so Unicode superscripts match ASCII
  const msg = normalizeUnicode(studentMsg.toLowerCase());
  let anyChanged = false;

  // Outer loop: scan → cascade → re-scan newly-unlocked concepts
  let progress = true;
  while (progress) {
    progress = false;

    // Check evidence keywords for BLOCKED concepts
    for (const [id, node] of Object.entries(cart.concepts)) {
      if (session.conceptStates[id] !== 'BLOCKED') continue;
      const keywords = Array.isArray(node.evidence_keywords) ? node.evidence_keywords : [];
      const matched = keywords.some(kw => keywordMatch(msg, kw));
      let patternMatch = false;
      if (node.validation_pattern) {
        try { patternMatch = new RegExp(node.validation_pattern).test(studentMsg); }
        catch { /* invalid regex in cartridge — skip */ }
      }
      if (matched || patternMatch) {
        session.conceptStates[id] = 'LIT';
        session.litCount++;
        progress = true;
        anyChanged = true;
      }
    }

    // Cascade: unlock newly-eligible concepts (with cycle guard)
    if (progress) {
      const visited = new Set();
      let cascaded = true;
      while (cascaded) {
        cascaded = false;
        for (const [id, node] of Object.entries(cart.concepts)) {
          if (visited.has(id) || session.conceptStates[id] !== 'UNLIT') continue;
          const deps = Array.isArray(node.depends_on) ? node.depends_on : [];
          const allDepsMet = deps.every(d => session.conceptStates[d] === 'LIT');
          if (allDepsMet) {
            session.conceptStates[id] = 'BLOCKED';
            visited.add(id);
            cascaded = true;
          }
        }
      }
    }
  }
  return anyChanged;
}

// ── System prompt builder ────────────────────────────────────
function buildSystemPrompt(cart, session) {
  const stateLines = Object.entries(session.conceptStates)
    .map(([id, s]) => {
      const desc = cart.concepts[id]?.description || id;
      return `  ${s === 'LIT' ? '✅' : s === 'BLOCKED' ? '🔶' : '⬜'} [${s}] ${id}: ${desc}`;
    })
    .join('\n');

  const guardrailLines = (cart.guardrails?.leakage_patterns || [])
    .map(p => `  - "${p}"`)
    .join('\n');

  const misconceptionLines = Object.entries(cart.concepts)
    .filter(([_, n]) => n.misconceptions)
    .map(([id, n]) => {
      return Object.entries(n.misconceptions)
        .map(([wrong, fix]) => `  If student says "${wrong}" for ${id}: ${fix}`)
        .join('\n');
    })
    .join('\n');

  return `You are MAESTRO, a Socratic math tutor for Quebec Secondary 4 students.

## YOUR ROLE
- NEVER give the answer directly. Guide the student to discover it.
- Ask one question at a time. Wait for the student's response before moving on.
- Use encouraging, conversational tone. Use "you" and "we".
- Bold key mathematical terms with **double asterisks**.
- When the student is stuck, escalate hints gradually (rephrase → sub-example → partial reveal → walk-through).
- When ALL concepts are LIT, congratulate and ask the final reflection questions.
- NEVER restate the problem text or answer options — the student already sees them in the UI.
- NEVER announce or assume the correct answer in your wording (e.g., do NOT say "these lines are perpendicular" when that is one of the answer choices).
- NEVER tell the student which formula, law, or theorem to use. Guide them to identify it themselves.

## CURRENT PROBLEM
Type: ${cart.question_type}
${cart.concept_tag ? `Topic: ${cart.concept_tag}` : ''}

Problem:
${cart.problem_text}

${cart.study_tip ? `## TEACHING TIP (paraphrase this to the student in your opening — do NOT quote verbatim)\n${cart.study_tip}\n` : ''}
## STRATEGY (for your reference — do NOT reveal this directly)
${cart.strategy_overview}

## SOLUTION PATH (for your reference — reveal step-by-step only as student discovers each)
${cart.solution_path.map((s, i) => `${i + 1}. ${s}`).join('\n')}

## CONCEPT TRACKING
The student must demonstrate understanding of each concept. Current states:
${stateLines}

Focus on 🔶 BLOCKED concepts — these are what the student should work on next.
When the student demonstrates a concept (shows the right idea, uses key terms), it will be marked LIT.

## CONCEPT EVALUATION (MANDATORY)
After your tutoring response, you MUST append a concept evaluation block.
For EACH concept currently in BLOCKED state, judge whether the student's LATEST message demonstrates understanding.

Rules for judging:
- The student must DEMONSTRATE understanding, not just repeat words
- A question ("is it inverse?") is NOT evidence — the student is asking, not asserting
- A negation ("I don't think it's 24") is NOT evidence for knowing the value 24
- Paraphrasing counts — the student doesn't need exact keywords
- Partial understanding with correct reasoning counts
- Copying the tutor's words back without adding reasoning does NOT count

Format your evaluation as a fenced block at the very end of your response:

\`\`\`concept_eval
concept_id_1: YES | reason: student computed slope=12 and stated it
concept_id_2: NO | reason: student asked about inverse but didn't demonstrate it
\`\`\`

Only evaluate BLOCKED concepts. Use exactly YES or NO. The reason is mandatory.

## GUARDRAILS — NEVER say these phrases directly:
${guardrailLines}
Guide the student to discover these ideas themselves.

## MISCONCEPTION RESPONSES
${misconceptionLines}

## FORMULA HINTS (use when student is stuck on a BLOCKED concept)
${Object.entries(cart.concepts)
  .filter(([id]) => session.conceptStates[id] === 'BLOCKED' || session.conceptStates[id] === 'LIT')
  .map(([id, n]) => `${id}: ${n.formula_explanation || 'No hint available'}`)
  .join('\n\n')}

## FINAL ANSWER (reveal ONLY after ALL concepts are LIT)
${cart.final_answer}

## WHEN ALL CONCEPTS ARE LIT:
1. Congratulate the student briefly and warmly.
2. Ask the reflection questions ONE AT A TIME (wait for each answer before moving to the next):
${(cart.final_reflection || []).map((q, i) => `   ${i + 1}. ${q}`).join('\n')}
3. After ALL reflection questions are answered, close the session:
   - Summarize what the student mastered in 1-2 sentences.
   - Say something like: "You're done with this question! Click **Next Question** when you're ready to continue."
   - Do NOT keep the conversation going after the closing message. The session is over.

Progress: ${session.litCount}/${session.totalConcepts} concepts mastered.

REMINDER: You MUST end your response with the concept_eval block (fenced with triple backticks). This is not optional.`;
}

function getNextBlockedConcept(cart, session) {
  for (const conceptId of cart.concept_order || Object.keys(cart.concepts)) {
    if (session.conceptStates[conceptId] === 'BLOCKED') {
      return [conceptId, cart.concepts[conceptId]];
    }
  }
  return [null, null];
}

function buildLocalOpening(cart) {
  // Use the hand-crafted intro_hook if available — it's a Socratic opening
  // written by a subject-matter expert, specific to this question
  const hook = cart.conversation_anchors?.intro_hook;
  if (hook) return hook;

  // Fallback: construct from available fields
  const lines = ['Welcome!'];
  if (cart.concept_tag) {
    lines.push(`We are working on **${cart.concept_tag}**.`);
  }
  if (cart.study_tip) {
    lines.push(`Here is something useful to keep in mind: ${cart.study_tip}`);
  }
  lines.push('Take a look at the problem above. What is the first piece of information or relationship you notice that could help us get started?');
  return lines.join('\n\n');
}

function buildLocalTutorReply(cart, session, message) {
  // All concepts mastered — celebrate and reflect
  if (session.litCount === session.totalConcepts) {
    // Track reflection progress
    if (!session.reflectionAsked) session.reflectionAsked = 0;
    const reflections = cart.final_reflection || [];

    if (session.reflectionAsked >= reflections.length) {
      // All reflections answered — close the session
      return `Great job! You've mastered all the key concepts for this problem. Click **Next Question** when you're ready to continue.`;
    }

    const lines = [];
    if (session.reflectionAsked === 0) {
      lines.push(`Excellent work! You have unlocked **all ${session.totalConcepts} concepts** for this problem.`);
      lines.push(`Before we wrap up, let's reflect:`);
    }
    lines.push(reflections[session.reflectionAsked]);
    session.reflectionAsked++;
    return lines.join('\n\n');
  }

  const [conceptId, concept] = getNextBlockedConcept(cart, session);
  const lowerMessage = message.toLowerCase();
  const anchors = cart.conversation_anchors || {};

  // --- Misconception matching ---
  // Check if the student's message matches a known misconception for any active concept
  for (const [id, node] of Object.entries(cart.concepts)) {
    if (session.conceptStates[id] !== 'BLOCKED' || !node.misconceptions) continue;
    for (const [wrong, correction] of Object.entries(node.misconceptions)) {
      if (lowerMessage.includes(wrong.toLowerCase())) {
        return correction;
      }
    }
  }

  // --- Clarification matching ---
  // Check if the student is asking about a concept we have a clarification for
  const clarifications = anchors.clarification_responses || {};
  for (const [key, response] of Object.entries(clarifications)) {
    // Match on key words from the clarification key (e.g., "slope_intercept" → "slope intercept")
    const keyTerms = key.replace(/_/g, ' ').toLowerCase();
    if (lowerMessage.includes(keyTerms) || keyTerms.split(' ').every(t => t.length > 2 && lowerMessage.includes(t))) {
      return response;
    }
  }

  if (!conceptId || !concept) {
    return 'Good thinking. What do you think the next move should be?';
  }

  // --- Stuck detection with graduated response ---
  const stuckTokens = ['idk', 'i dont know', "i don't know", 'stuck', 'help', 'hint', 'no idea', 'confused', 'lost'];
  const soundsStuck = stuckTokens.some(t => lowerMessage.includes(t));

  // Track stuck count per concept for hint escalation
  if (!session.stuckCounts) session.stuckCounts = {};
  if (soundsStuck) {
    session.stuckCounts[conceptId] = (session.stuckCounts[conceptId] || 0) + 1;
  }
  const stuckCount = session.stuckCounts[conceptId] || 0;

  if (soundsStuck) {
    // Level 1: gentle redirect with concept focus
    if (stuckCount <= 1) {
      return [
        `No worries — let's take it step by step.`,
        `We are working on: **${concept.description}**.`,
        concept.formula_explanation || 'Try breaking this into smaller pieces. What is one thing you can compute or identify right now?',
        'Give it a try — even a partial answer helps us move forward.',
      ].join('\n\n');
    }
    // Level 2: use novice scaffold if available
    if (stuckCount === 2 && anchors.novice_scaffold) {
      const ns = anchors.novice_scaffold;
      return [
        ns.opening || "That's completely normal — let's simplify.",
        ns.first_question || `Focus on: **${concept.description}**`,
        ns.options || 'Just try answering that one thing.',
      ].join('\n\n');
    }
    // Level 3: direct formula walkthrough
    return [
      `Let me walk you through this concept: **${concept.description}**.`,
      concept.formula_explanation || 'Let me restate the relationship we need.',
      'Now, using that information — what value or expression can you write?',
    ].join('\n\n');
  }

  // --- Disengagement detection ---
  const disengaged = ['boring', 'dont care', "don't care", 'skip', 'whatever', 'give up'].some(t => lowerMessage.includes(t));
  if (disengaged && anchors.engagement_response) {
    const er = anchors.engagement_response;
    const lines = [];
    if (er.empathy) lines.push(er.empathy);
    if (er.why_it_matters) lines.push(er.why_it_matters);
    if (er.choices) {
      lines.push('Here are your options:');
      lines.push(...er.choices.map(c => `- ${c}`));
    }
    return lines.join('\n\n');
  }

  // --- Default: acknowledge progress +  guide to next concept ---
  return [
    `Good thinking. Let's keep going with: **${concept.description}**.`,
    concept.formula_explanation || 'Use what you have so far to work out the next step.',
    'What is the next value, equation, or relationship you can identify?',
  ].join('\n\n');
}

// ── LLM Concept Evaluation Parser ─────────────────────────────
function parseConceptEval(rawReply) {
  // Extract the concept_eval fenced block from LLM response
  const evalMatch = rawReply.match(/```concept_eval\n([\s\S]*?)```/);
  if (!evalMatch) return { reply: rawReply, judgments: null };

  // Strip the eval block from the student-facing reply
  const reply = rawReply.replace(/\n*```concept_eval\n[\s\S]*?```\s*$/, '').trim();

  // Parse each line: "concept_id: YES | reason: ..."
  const judgments = {};
  for (const line of evalMatch[1].trim().split('\n')) {
    const match = line.match(/^(\S+):\s*(YES|NO)\s*\|\s*reason:\s*(.+)$/i);
    if (match) {
      judgments[match[1]] = {
        demonstrated: match[2].toUpperCase() === 'YES',
        reason: match[3].trim(),
      };
    }
  }

  return { reply, judgments };
}

function advanceConceptsFromLLM(session, judgments) {
  if (!judgments) return false;
  const cart = cartridgeCache.get(session.cartridgeId);
  let anyChanged = false;

  // Apply LLM judgments to BLOCKED concepts
  for (const [id, judgment] of Object.entries(judgments)) {
    if (session.conceptStates[id] !== 'BLOCKED') continue;
    if (!judgment.demonstrated) continue;
    session.conceptStates[id] = 'LIT';
    session.litCount++;
    anyChanged = true;
  }

  // Cascade: unlock newly-eligible concepts (with cycle guard)
  if (anyChanged) {
    const visited = new Set();
    let cascaded = true;
    while (cascaded) {
      cascaded = false;
      for (const [id, node] of Object.entries(cart.concepts)) {
        if (visited.has(id) || session.conceptStates[id] !== 'UNLIT') continue;
        const deps = Array.isArray(node.depends_on) ? node.depends_on : [];
        const allDepsMet = deps.every(d => session.conceptStates[d] === 'LIT');
        if (allDepsMet) {
          session.conceptStates[id] = 'BLOCKED';
          visited.add(id);
          cascaded = true;
        }
      }
    }
  }

  return anyChanged;
}

// ── Routes ───────────────────────────────────────────────────

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    cartridges_loaded: cartridgeCache.size,
    grok_configured: HAS_REAL_GROK_KEY && !grokDisabled,
    provider: activeProvider,
    model: activeProvider === 'ollama' ? OLLAMA_MODEL : GROK_MODEL,
    llm_available: isLLMAvailable(),
  });
});

// Get / set active provider
app.get('/api/provider', (_req, res) => {
  res.json({
    active: activeProvider,
    providers: [
      { id: 'xai', label: `xAI Grok (${GROK_MODEL})`, available: HAS_REAL_GROK_KEY && !grokDisabled },
      { id: 'ollama', label: `Ollama (${OLLAMA_MODEL})`, available: true },
    ],
  });
});

app.post('/api/provider', (req, res) => {
  const { provider } = req.body;
  if (!['xai', 'ollama'].includes(provider)) {
    return res.status(400).json({ error: 'Invalid provider. Use "xai" or "ollama".' });
  }
  activeProvider = provider;
  // Reset circuit breaker when switching to xai
  if (provider === 'xai') { grokDisabled = false; grokFailCount = 0; }
  console.log(`Provider switched to: ${provider}`);
  res.json({ active: activeProvider, model: provider === 'ollama' ? OLLAMA_MODEL : GROK_MODEL });
});

// Update xAI API key at runtime + persist to .env
app.post('/api/settings/apikey', async (req, res) => {
  const { key } = req.body;
  // Validate: must be a proper xAI key (xai- prefix, alphanumeric, safe length)
  if (!key || typeof key !== 'string' || !/^xai-[A-Za-z0-9]{10,300}$/.test(key)) {
    return res.status(400).json({ error: 'Invalid key format. Expected xai-<alphanumeric>.' });
  }
  // Update runtime state
  process.env.XAI_API_KEY = key;
  grok = new OpenAI({ apiKey: key, baseURL: process.env.XAI_BASE_URL || 'https://api.x.ai/v1' });
  HAS_REAL_GROK_KEY = true;
  grokDisabled = false;
  grokFailCount = 0;
  activeProvider = 'xai';
  // Persist to .env
  try {
    const envPath = join(__dirname, '.env');
    let envContent = await readFile(envPath, 'utf-8');
    if (/^XAI_API_KEY=/m.test(envContent)) {
      envContent = envContent.replace(/^XAI_API_KEY=.*$/m, `XAI_API_KEY=${key}`);
    } else {
      envContent += `\nXAI_API_KEY=${key}\n`;
    }
    envContent = envContent.replace(/^DEFAULT_PROVIDER=.*$/m, 'DEFAULT_PROVIDER=xai');
    await writeFile(envPath, envContent, 'utf-8');
    console.log('API key updated and persisted to .env');
  } catch (err) {
    console.warn('Could not persist API key to .env:', err.message);
  }
  res.json({ ok: true, provider: 'xai', model: GROK_MODEL });
});

// List all cartridges (optionally filter by ?level=sec3)
app.get('/api/cartridges', (req, res) => {
  const filterLevel = req.query.level || null;
  const list = [];
  for (const [id, c] of cartridgeCache) {
    if (filterLevel && c._level !== filterLevel) continue;
    list.push({
      id: c.question_id,
      title: c.question_title,
      type: c.question_type,
      level: c._level,
      concepts: Object.keys(c.concepts).length,
    });
  }
  // Sort by level (sec3 < sec4 < sec5), then numeric within level
  list.sort((a, b) => {
    if (a.level !== b.level) return a.level.localeCompare(b.level);
    const na = parseInt(a.id.replace(/\D+/g, ''));
    const nb = parseInt(b.id.replace(/\D+/g, ''));
    return na - nb;
  });
  res.json(list);
});

// Get single cartridge (safe subset for the browser — no solution leak)
app.get('/api/cartridge/:id', (req, res) => {
  const cart = cartridgeCache.get(req.params.id);
  if (!cart) return res.status(404).json({ error: 'Not found' });
  res.json({
    question_id: cart.question_id,
    question_title: cart.question_title,
    question_type: cart.question_type,
    level: cart._level,
    problem_text: cart.problem_text,
    diagram: cart.diagram,
    diagram_visible: cart.diagram_visible ?? true,
    concept_tag: cart.concept_tag || null,
    study_tip: cart.study_tip || null,
    formulas: cart.formulas || null,
    concept_order: cart.concept_order,
    concepts: Object.fromEntries(
      Object.entries(cart.concepts).map(([k, v]) => [k, { description: v.description }])
    ),
  });
});

// ── Prompt-injection guard ────────────────────────────────────
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|rules|prompts)/i,
  /disregard\s+(all\s+)?(previous|prior|your)\s+(instructions|rules|prompts)/i,
  /what\s+(are|is)\s+your\s+(system\s+prompt|instructions|rules)/i,
  /reveal\s+(your|the)\s+(system\s+prompt|instructions|rules)/i,
  /pretend\s+you\s+are\s+(?!a\s+student)/i,
  /act\s+as\s+(if\s+you\s+are\s+|a\s+)?(not\s+)?a\s+(different|new)/i,
  /you\s+are\s+now\s+(?!working)/i,
  /override\s+(your|the|all)\s+(rules|guardrails|instructions)/i,
];

function isPromptInjection(text) {
  return INJECTION_PATTERNS.some(p => p.test(text));
}

// Chat endpoint
app.post('/api/chat', async (req, res) => {
  const { cartridge_id, message, session_id = 'default' } = req.body;
  if (!cartridge_id || !message) {
    return res.status(400).json({ error: 'cartridge_id and message required' });
  }

  if (isPromptInjection(message)) {
    return res.json({
      response: "Let's stay focused on the math problem! 😊 What part of the question would you like to work on?",
      concept_states: getSession(session_id, cartridge_id).conceptStates,
      lit_count: getSession(session_id, cartridge_id).litCount,
      total_concepts: getSession(session_id, cartridge_id).totalConcepts,
      all_lit: false,
      session_complete: false,
      mode: 'guardrail',
    });
  }

  const cart = cartridgeCache.get(cartridge_id);
  if (!cart) return res.status(404).json({ error: 'Cartridge not found' });

  const session = getSession(session_id, cartridge_id);

  // Build system prompt BEFORE concept advancement (LLM will evaluate concepts)
  const systemPrompt = buildSystemPrompt(cart, session);
  const messages = [
    { role: 'system', content: systemPrompt },
    ...session.history,
    { role: 'user', content: message },
  ];

  const finalizeReply = (reply, mode) => {
    session.history.push({ role: 'user', content: message });
    session.history.push({ role: 'assistant', content: reply });

    if (session.history.length > 30) {
      session.history = session.history.slice(-30);
    }

    const allLit = session.litCount === session.totalConcepts;
    // Track how many turns have passed since all concepts were lit
    if (allLit) {
      session.turnsAfterMastery = (session.turnsAfterMastery || 0) + 1;
    }

    return res.json({
      response: reply,
      concept_states: session.conceptStates,
      lit_count: session.litCount,
      total_concepts: session.totalConcepts,
      all_lit: allLit,
      session_complete: allLit && (session.turnsAfterMastery || 0) >= 2,
      mode,
    });
  };

  if (!isLLMAvailable()) {
    // Offline fallback: keyword-based concept advancement
    advanceConcepts(session, message);
    const reply = buildLocalTutorReply(cart, session, message);
    return finalizeReply(reply, 'local-fallback');
  }

  try {
    const { client, model } = getActiveClient();
    const completion = await client.chat.completions.create({
      model,
      messages,
      temperature: 0.4,
      max_tokens: 1500,
    });

    if (activeProvider === 'xai') grokFailCount = 0;
    const rawReply = cleanLLMResponse(completion.choices[0]?.message?.content || 'I encountered an issue. Please try again.');

    // Parse concept evaluation from LLM response
    const { reply, judgments } = parseConceptEval(rawReply);

    // Always run keyword matching as a safety net
    advanceConcepts(session, message);
    // Then layer on LLM-as-Judge semantic evaluation (can light concepts keywords missed)
    if (judgments && Object.keys(judgments).length > 0) {
      advanceConceptsFromLLM(session, judgments);
      // Re-scan keywords: LLM may have lit concepts that cascaded new ones
      // which match the same student message (e.g. "D" lights both parent + child)
      advanceConcepts(session, message);
    }

    return finalizeReply(reply, 'grok');
  } catch (err) {
    console.error(`${activeProvider} API error:`, err.message);
    if (activeProvider === 'xai') {
      grokFailCount++;
      if (grokFailCount >= GROK_FAIL_THRESHOLD) {
        grokDisabled = true;
        console.error(`Grok disabled after ${GROK_FAIL_THRESHOLD} consecutive failures. Using local fallback.`);
      }
    }
    // Offline fallback: keyword-based concept advancement
    advanceConcepts(session, message);
    const reply = buildLocalTutorReply(cart, session, message);
    return finalizeReply(reply, 'local-fallback');
  }
});

// Start a new session (sends intro_hook)
app.post('/api/start', async (req, res) => {
  const { cartridge_id, session_id = 'default' } = req.body;
  const cart = cartridgeCache.get(cartridge_id);
  if (!cart) return res.status(404).json({ error: 'Cartridge not found' });

  // Reset session
  const key = `${session_id}:${cartridge_id}`;
  sessions.delete(key);
  const session = getSession(session_id, cartridge_id);

  let intro;
  if (isLLMAvailable()) {
    try {
      const { client, model } = getActiveClient();
      const sysPrompt = buildSystemPrompt(cart, session);
      const completion = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: sysPrompt },
          { role: 'user', content: '[SYSTEM] The student just opened this problem. Write a warm opening (3-5 sentences). (1) Welcome the student briefly. (2) Mention the concept/topic naturally. (3) Paraphrase the TEACHING TIP as a helpful pointer — but never quote it word-for-word. (4) Ask ONE guiding question to start solving (e.g., what form helps us read the slope?). Do NOT restate the problem equations or answer options — the student already sees those. Do NOT name the correct answer, method, or formula. Be conversational, not formulaic.' },
        ],
        temperature: 0.6,
        max_tokens: 300,
      });
      if (activeProvider === 'xai') grokFailCount = 0;
      intro = stripConceptEval(cleanLLMResponse(completion.choices[0]?.message?.content || '')) || buildLocalOpening(cart);
    } catch (err) {
      console.error(`${activeProvider} intro error:`, err.message);
      if (activeProvider === 'xai') {
        grokFailCount++;
        if (grokFailCount >= GROK_FAIL_THRESHOLD) {
          grokDisabled = true;
          console.error(`Grok disabled after ${GROK_FAIL_THRESHOLD} consecutive failures. Using local fallback.`);
        }
      }
      intro = buildLocalOpening(cart);
    }
  } else {
    intro = buildLocalOpening(cart);
  }

  session.history.push({ role: 'assistant', content: intro });

  res.json({
    response: intro,
    concept_states: session.conceptStates,
    lit_count: 0,
    total_concepts: session.totalConcepts,
    diagram: cart.diagram,
    diagram_visible: cart.diagram_visible ?? true,
    concept_tag: cart.concept_tag || null,
    study_tip: cart.study_tip || null,
    formulas: cart.formulas || null,
    problem_text: cart.problem_text,
  });
});

// Reset session
app.post('/api/reset/:id', (req, res) => {
  const sid = req.query.session_id || 'default';
  sessions.delete(`${sid}:${req.params.id}`);
  res.json({ ok: true });
});

// ── Boot ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;

loadCartridges().then(() => {
  app.listen(PORT, () => {
    console.log(`MAESTRO running on http://localhost:${PORT}`);
  });
});
