# Fraud Saathi 🛡️

**Dhokha hua? Boliye.** A voice-first helper for the first minutes after a cyber fraud in India.

Built for **India Runs on Voice** (Scaler × Wispr Flow), Round 2 · Theme: *Everyday access for all*

---

## The problem

Indians reported **₹22,495 crore** lost to cyber fraud in 2025, across **28 lakh+ complaints**. Money can only be put on hold if the fraud is reported fast, to the **1930** helpline / **cybercrime.gov.in** and to the bank. But the victim is usually panicking, often elderly, often not comfortable in English. They face a long English form, don't know which details matter (UTR, scammer's number, bank), and lose precious time. Some are *still on the call* with a fake "CBI officer" in a "digital arrest".

## What Fraud Saathi does

The user taps one button and **says what happened, in their own language**. Fraud Saathi:

1. **Detects the language automatically**: Hindi, English, Hinglish, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi. It **replies in the same language**, as text and as speech.
2. **Decides**: scam or not, which of 13 scam types, how sure it is, and the **stage**: scammer *still in contact*, *money already lost*, or *no loss yet*. The order of advice depends on the stage: hang up first vs call 1930 first.
3. **Speaks a short action plan.** Every step links to the official source it came from (I4C, RBI, NPCI, DoT Sanchar Saathi).
4. **Asks back by voice for the missing details** (amount, bank, when, UTR, scammer's number) and fills a live **case card**. A clock shows time since the money left.
5. **Writes the paperwork**:
   - a pre-filled **National Cyber Crime Reporting Portal complaint**
   - a **bank letter** with the right legal framing: RBI's 2017 limited-liability circular for unauthorised debits, or a "flag and hold the beneficiary account" request for transfers the victim was tricked into making
   - Both can be copied, printed or shared. They are drafts only, since there is no public filing API.

> Form factor: a **mobile-first web app, installable as a PWA**. A panicking victim won't install an app. A link opens instantly and can be forwarded on WhatsApp.

## Quick start

```bash
docker compose up --build
# open http://localhost:3000
```

**No keys needed.** Without keys, the app uses the browser's own speech and a rule-based decision engine. Features that need a key show "key not set". For the full voice + AI pipeline:

```bash
cp .env.example .env     # add GNANI_API_KEY and OPENROUTER_API_KEY
docker compose up --build
```

Without Docker (Node 20+): `node --env-file=.env server/index.js`. Tests: `npm test` (14 tests, no network needed).

> Phone browsers only allow the microphone on `https://` or `localhost`. To demo on a phone: `cloudflared tunnel --url http://localhost:3000`.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["📱 Browser (vanilla JS PWA)"]
    MIC["Mic → 16 kHz WAV<br/>(28 s per turn)"]
    UI["Verdict · case card · clock<br/>plan with sources · drafts"]
    SPK["Speaker"]
  end

  subgraph Server["Node 22 server (zero dependencies)"]
    STT["/api/stt"]
    TURN["/api/turn"]
    TTS["/api/tts"]
    subgraph Agent["agent.js: one turn"]
      R1["Redact OTP / PIN / card / Aadhaar"]
      R2["Rules: scam signals, stage,<br/>amount / UTR / phone extraction"]
      R3["RAG: BM25 over 50 official-source chunks<br/>+ pinned 1930 & RBI chunks"]
      R4["LLM decides<br/>(strict JSON schema)"]
      R5["Safety guard"]
      R6["Drafts: complaint + bank letter"]
    end
  end

  GN1["Gnani Prisma v3.0<br/>STT + auto language ID"]
  OR["OpenRouter<br/>Gemini 3.7 Flash → 3.1 Flash-Lite fallback"]
  GN2["Gnani Timbre v3.0 TTS"]

  MIC --> STT --> GN1 --> STT --> TURN
  TURN --> R1 --> R2 --> R3 --> R4 --> R5 --> R6 --> UI
  R4 <--> OR
  UI --> TTS --> GN2 --> SPK
```

### How one turn works

| Step | What happens | Where |
|---|---|---|
| 1. Listen | Browser records 16 kHz mono WAV (works in every browser, unlike webm), auto-stops before the 30 s API limit | `public/recorder.js` |
| 2. Transcribe | Gnani **Prisma v3.0** with `language_code=indic-auto` returns the transcript + detected language | `server/gnani.js` |
| 3. Protect | OTPs, PINs, CVVs, passwords, card and Aadhaar numbers are masked **before** anything is stored or sent to the LLM | `server/rules.js` → `redact()` |
| 4. Hint & extract | Multilingual keyword signals give a first guess at type and stage. Regexes pull amount, minutes ago, bank, UPI ID, phone, UTR | `server/rules.js` |
| 5. Retrieve | BM25 over `kb/kb.json` (50 chunks, each with an official source URL), boosted by scam type and stage. 1930/CFCFRMS is always pinned when money is at risk; RBI liability and Ombudsman chunks are pinned once money is lost | `server/rag.js` |
| 6. Decide | One LLM call (Gemini 3.7 Flash via OpenRouter, low reasoning effort, strict JSON schema) returns verdict, type, stage, facts, spoken reply, next question, plan steps with `source_id`, and an English incident summary | `server/agent.js` |
| 7. Guard | See the next section | `server/agent.js` |
| 8. Respond | Reply text + Timbre TTS in the same language, live case card, sourced plan, drafts | `public/app.js`, `server/drafts.js` |

### Safety guard: the LLM decides, but it can't invent

- **1930 first.** When money is lost or at risk, the first plan step is *always* 1930 / cybercrime.gov.in, even if the model forgot it.
- **No invented numbers.** Any sentence with a phone-like number the **user** didn't say and the knowledge base doesn't contain is dropped. That covers Devanagari digits and spaced or dashed digits.
- **No invented websites.** Only official domains from the knowledge base (`*.gov.in`, `rbi.org.in`, `npci.org.in`, …) survive.
- **No model-made identifiers.** A UTR, phone or UPI ID only enters the case card if it appears in the user's own words.
- **Verdict floor.** Strong rule evidence (e.g. a live "digital arrest" call) can't be overruled into "looks safe".
- **Sticky stage.** Once money is reported lost, it stays that way for the case.
- **Fallbacks everywhere.** Primary model → faster fallback model → rules engine. If every sentence is unsafe, the vetted template is spoken instead of silence.
- **Untrusted input.** The session round-trips through the browser, so it is sanitised every turn. Bad JSON gets a 400, and the rate limit uses the socket IP.

### Knowledge base

`kb/kb.json` has 50 paraphrased chunks built from **35+ official sources**:
- I4C / MHA / PIB on 1930 and CFCFRMS
- RBI circular RBI/2017-18/15 on limited liability
- RBI Integrated Ombudsman FAQs
- NPCI UPI complaint flow
- DoT Sanchar Saathi (Chakshu, TAFCOP, CEIR)
- CERT-In and bank advisories
- red flags and advice for each of the 13 scam types

`docs/SOURCES.md` lists every source. `docs/UNVERIFIED.md` lists **16 things we deliberately do not claim**, e.g. any exact "golden hour" minute count, because no official source gives one.

## Evaluation

`eval/` holds **31 labelled scenarios**:
- all 13 scam types and all stages
- Hindi (Devanagari), Hinglish, English, Marathi, Tamil, Bengali
- hard negatives (a genuine bank alert, a legit refund, a friend borrowing money)
- prompt-injection and secret-leak attacks

```bash
node --env-file=.env eval/run.js      # live LLM path
FORCE_RULES=1 node eval/run.js        # keyless rules-engine baseline
```

Keyless rules-engine baseline: **verdict 87% (precision 92%, recall 92%)**, fact recall 91%, 1930-when-required 89%, **0 secret leaks**, median latency 1 ms. Tamil and Bengali need the LLM path; the rules engine covers Hindi, Hinglish and English.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Speech-to-text | Gnani **Prisma v3.0** (`indic-auto`) | Trained on Indian phone audio and code-mixed speech, with automatic language detection |
| Decider LLM | **Gemini 3.7 Flash** via OpenRouter, fallback **Gemini 3.1 Flash-Lite** | Fast (≈1.3 s median latency), strong in Indian languages, strict structured outputs. Swappable with one env var |
| Text-to-speech | Gnani **Timbre v3.0** | Natural Indian voices in all supported languages |
| Server | Node 22, **no npm dependencies** | Nothing to install, so `docker compose up` can't fail on packages |
| Frontend | Vanilla HTML/CSS/JS, PWA | 45 KB, no build step, loads on slow 3G |

## Project layout

```
server/index.js      HTTP server, static files, /api/status /api/stt /api/turn /api/tts, rate limit
server/agent.js      one conversational turn: prompt, schema, guard, fallbacks
server/gnani.js      Gnani STT/TTS client + OpenRouter LLM client with fallback model
server/rag.js        retriever (BM25 + tag boosts + pinned chunks)
server/rules.js      multilingual scam signals, fact extraction, redaction
server/templates.js  keyless replies in Hindi / Hinglish / English
server/drafts.js     complaint + bank-letter drafts (letter framing depends on scam type)
server/lang.js       language detection and codes
public/              index.html, app.js, recorder.js (WAV encoder), styles.css, PWA manifest
kb/kb.json           knowledge base (50 chunks, each with source_url)
eval/                31-case evaluation set + runner
test/                node:test suite (14 tests, LLM mocked)
```

## Honest limits

- An **unofficial helper**, not affiliated with I4C, MHA, RBI or any bank. It never files complaints or contacts banks, and it can be wrong. In an emergency, call **1930** or **112**.
- Recovery is never promised.
- STT turns are capped at 30 s by the API, so long stories take a few turns.
- Keyless mode replies only in Hindi, Hinglish and English, and needs Chrome for the mic.
- Fraud Saathi stores nothing on its server. Speech and AI providers process the audio and text to answer.

## License

MIT
