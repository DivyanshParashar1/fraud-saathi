# Fraud Saathi — demo video script (2:55)

Format: a **hybrid**. Animated scenes for the story and the architecture, and **real screen recordings** for the product. The rules say the video must show the product working, so scenes 4–6 must be real footage of the app answering a real voice.

- Narrator: Gnani Timbre, English with an Indian accent (`en-IN`).
- Victim lines: a second Gnani voice in Hindi/Hinglish (`hi-IN`).
- Generate every narration clip with `node --env-file=.env tools/voiceover.js` (lines are in `narration.json`).
- Resolution 1920×1080, 30 fps. Phone footage in a phone frame on the right, captions on the left.
- Brand: navy `#14213d`, saffron `#f4a259`, alert red `#c0392b`, paper `#fbf8f3`. Font: Inter / Noto Sans Devanagari.

---

## Scene 1: Hook (0:00 – 0:14) · animated
**Visual:** Dark screen. A phone buzzes: *"SBI KYC Dept calling…"*. Cut to an SMS sliding in: *"Rs 38,000 debited from A/c XX4417"*. A clock starts ticking in the corner.
**On-screen text:** "10 minutes ago."
**Narration (N1):** "Ten minutes ago, Rajesh, fifty-eight, from Kanpur, shared an OTP with a caller pretending to be his bank. Thirty-eight thousand rupees are gone. What he does in the next few minutes matters."

## Scene 2: The problem (0:14 – 0:30) · animated
**Visual:** Big counters roll up: **₹22,495 crore** lost in 2025 · **28 lakh+** complaints. Then a long English form, and a confused elderly face. Word cloud: UTR? RRN? Which bank? Which portal?
**On-screen text:** "Fast reporting gives the best chance to hold the money. But victims panic, and the help is in English forms."
**Narration (N2):** "Indians lost over twenty-two thousand crore rupees to cyber fraud last year. Reporting fast to 1930 and the bank gives the best chance of holding the money. But victims are panicking, many are elderly, and the help is a long English form."

## Scene 3: Meet Fraud Saathi (0:30 – 0:40) · animated → app
**Visual:** Shield logo draws in, then the app home screen on a phone: one big orange mic button, red "Call 1930" bar.
**On-screen text:** "Fraud Saathi: Dhokha hua? Boliye."
**Narration (N3):** "Fraud Saathi. You don't fill a form. You just speak, in your own language."

## Scene 4: Live demo, money lost (0:40 – 1:25) · SCREEN RECORDING (real voice)
**Record:** Phone (or Chrome mobile view) with keys set. Tap the mic and say in Hinglish:
> **V1 (spoken live by you, or the victim voice clip):** "Ek aadmi ne phone kiya, bola SBI se hoon, KYC update nahi kiya to account band ho jayega. Maine OTP bata diya aur mere 38 hazaar kat gaye, das minute pehle."

Show, in order (zoom on each):
1. Badge: **"Hinglish detected — replying in Hinglish"**
2. Verdict card: **SCAM · KYC/OTP scam · Money has left the account**
3. Saathi's spoken reply (let the audio play): calm, **1930 first**
4. The **"since the money left"** clock starts at ~10:00
5. Case card: amount ₹38,000, bank SBI, with **UTR amber = needed**. Saathi asks for the UTR.
6. Tap the mic and say: **"UTR hai 4 1 2 3 4 5 6 7 8 9 0 1"**. The UTR field fills.
7. Plan steps, then tap one **"source"** link, which opens the official page.

**Caption overlay (C4):** "Auto language detection · scam verdict · stage-aware plan · every step sourced"
**Narration (N4), over the first seconds before the live audio:** "Rajesh just speaks. Fraud Saathi detects Hinglish, decides it's a KYC scam, sees that money is already gone, and puts 1930 first. Then it asks only for what's missing."

## Scene 5: Live demo, scam still on the line, another language (1:25 – 1:50) · SCREEN RECORDING
**Record:** Tap "New case". Speak in **Hindi** (or Tamil/Bengali if you can, which best shows auto-detection):
> **V2:** "वीडियो कॉल पर एक आदमी पुलिस की वर्दी में है, बोल रहा है मैं डिजिटल अरेस्ट में हूँ, और दो लाख भेजने को कह रहा है। वो अभी भी कॉल पर है।"

Show: the badge changes to **Hindi**, the verdict reads **"Scammer is still in contact — act now"**, and the spoken reply says to *hang up now, police never arrest on video call, don't pay*. Amount shown as **"demanded"**, not lost.
**Narration (N5):** "If the scammer is still on the line, the advice changes: hang up first, send nothing. Same app, a different language, detected automatically."

## Scene 6: The paperwork (1:50 – 2:10) · SCREEN RECORDING
**Record:** Back on Rajesh's case, scroll to **Ready drafts**. Show the **Cybercrime complaint** tab (fields pre-filled), then the **Bank dispute letter** tab, then tap **Share**, which opens the WhatsApp share sheet.
**Caption (C6):** "Pre-filled complaint for cybercrime.gov.in · bank letter with the right RBI framing · drafts only, the user files"
**Narration (N6):** "Then the paperwork is ready: a pre-filled cybercrime complaint and a bank letter with the right legal framing. Rajesh can share it with his son in one tap."

## Scene 7: How it works (2:10 – 2:32) · animated diagram
**Visual:** Animated left-to-right pipeline:
Mic → **Gnani Prisma v3.0** (auto language ID) → **Gemini 3.1 Flash-Lite via OpenRouter** (Gemini 3.5 Flash-Lite fallback) + **RAG over 50 official-source chunks** (I4C, RBI, NPCI, Sanchar Saathi) → **Safety guard** (1930 first · no invented numbers or sites · OTP masking) → **Gnani Timbre** voice.
**On-screen text:** "The LLM decides. It can't invent."
**Narration (N7):** "Under the hood: Gnani's Prisma model hears and detects the language. Gemini Flash-Lite decides, grounded in fifty chunks from official sources. A safety guard keeps 1930 first, masks OTPs, and blocks any number or website the model makes up. Gnani's Timbre speaks the answer."

## Scene 8: Proof (2:32 – 2:44) · screen + animated
**Visual:** Terminal: `docker compose up`, then the app opens at localhost:3000 with no keys ("key not set" pills). Then a table flashes up: eval on 31 labelled cases, live LLM: 100% verdict (accepted set), 96.8% exact, 100% recall, 0 leaks, 2.2 s median; keyless rules: 93.5% exact verdict.
**Narration (N8):** "It starts with one command, even without keys, and we test it on thirty-one labelled cases across six languages, including tricky non-scams and prompt-injection attacks."

## Scene 9: Vision and close (2:44 – 2:55) · animated
**Visual:** Three icons light up: **WhatsApp voice note**, **IVR call for feature phones**, **"I got scammed" button inside bank and UPI apps**. Then the logo and the line.
**On-screen text:** "1930 is where the complaint lands. Fraud Saathi is where the victim starts."
**Narration (N9):** "Next: WhatsApp and phone-call access for every Indian, and a one-tap button inside banking apps. Fraud Saathi: 1930 is where the complaint lands, we're where the victim starts."

---

## Recording checklist
- [ ] `.env` has both keys. `node --env-file=.env server/index.js`. Status pills all green.
- [ ] Quiet room. Speak naturally, not too fast. Do 2–3 takes of each live line and keep the cleanest.
- [ ] For phone footage: `cloudflared tunnel --url http://localhost:3000` → open on your phone → screen-record.
- [ ] Turn off notifications. Hide bookmarks. Zoom the browser to 110–125% for readability.
- [ ] Keep the total **≤ 3:00** (the platform rejects longer videos). Upload to YouTube as **Unlisted**.
- [ ] Before submitting, check that the deck, the README and the video tell the same story: same name, same features, same numbers.
