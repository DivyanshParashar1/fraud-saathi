(() => {
  const $ = (id) => document.getElementById(id);
  const state = { session: {}, status: null, lastTurn: null, recorder: null, recognizer: null, audio: null, clockTimer: null, incidentAt: null, tab: 'complaint', busy: false, lastLang: null };

  const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
  const DEMOS = {
    arrest: 'Video call pe ek aadmi police ki uniform mein hai, bol raha hai main digital arrest mein hoon, mere naam pe parcel mein drugs mile hain. Keh raha hai ghar se bahar mat jao aur verification ke liye 2 lakh RBI account mein bhejo. Woh abhi bhi call pe hai.',
    kyc: 'Ek aadmi ne phone kiya bola SBI se hoon, KYC update nahi kiya to account band ho jayega. Maine OTP bata diya aur mere 38 hazaar kat gaye, abhi 10 minute pehle. Number tha 9876501234.',
    task: 'मुझे टेलीग्राम पर पार्ट टाइम जॉब का मैसेज आया, यूट्यूब वीडियो लाइक करने का टास्क था। पहले 200 रुपये मिले, फिर बोले निवेश करो तो मुनाफा डबल होगा। मैंने यूपीआई से 45000 रुपये भेज दिए, अब वो और पैसे मांग रहे हैं।',
    qr: 'Someone on OLX says he is an army officer and wants to buy my sofa. He sent a QR code on WhatsApp and says I have to scan it and enter my UPI PIN to receive the payment of 12,000 rupees.',
  };

  const FACT_LABELS = { amount: 'Amount lost', amount_demanded: 'Amount demanded', minutes_ago: 'When', bank_name: 'Bank / app', payment_method: 'Payment mode', transaction_id: 'Transaction ID / UTR', suspect_phone: 'Scammer\'s number', suspect_upi: 'Scammer\'s UPI ID', suspect_link_or_app: 'Link / app', platform: 'Contacted via', victim_name: 'Your name', victim_city: 'City' };
  const VERDICT_TEXT = { scam: 'Scam', likely_scam: 'Likely scam', unclear: 'Not sure yet', not_scam: 'Looks safe' };
  const STAGE_TEXT = { ongoing: 'Scammer is still in contact — act now.', money_lost: 'Money has left the account — report immediately.', no_loss_yet: 'No money lost yet — do not engage.', unknown: 'Tell us a bit more.' };

  // ---------- status ----------
  async function loadStatus() {
    try {
      const s = await (await fetch('/api/status')).json();
      state.status = s;
      const live = !!s.auto_language;
      $('voiceLine').textContent = live ? 'Voice: on' : 'Voice AI: key not set — using phone\'s voice';
      $('voiceLine').className = `voice-line ${live ? 'on' : 'off'}`;
      if (DEBUG) document.querySelectorAll('.debug-only').forEach((el) => (el.hidden = false));
      setPill('pill-stt', s.stt.startsWith('gnani') ? 'STT: Gnani Prisma v3' : 'STT: browser', s.stt.startsWith('gnani'));
      setPill('pill-llm', s.llm.includes('rules') ? 'Decider: rules (no key)' : `Decider: ${s.llm.split('/').pop()}`, !s.llm.includes('rules'));
      setPill('pill-tts', s.tts.startsWith('browser') ? 'TTS: browser' : 'TTS: Gnani Timbre', !s.tts.startsWith('browser'));
      $('fallbackLang').hidden = s.auto_language;
      if (!s.auto_language && !getRecognizer()) $('micLabel').innerHTML = 'Mic needs a Gnani key or Chrome<br><small>Type below, or try a demo</small>';
    } catch { setPill('pill-stt', 'Server offline', false); $('voiceLine').textContent = 'Server offline'; }
  }
  function setPill(id, text, live) { const el = $(id); el.textContent = text; el.className = `pill ${live ? 'live' : 'fallback'}`; }

  // ---------- conversation ----------
  function hideHello() { $('hello')?.remove(); }
  function addMsg(role, html, extra) {
    hideHello();
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.innerHTML = html;
    if (extra) div.appendChild(extra);
    $('thread').appendChild(div);
    $('thread').scrollTop = $('thread').scrollHeight;
    return div;
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function typing(on) {
    let t = document.querySelector('.typing');
    if (on && !t) { t = document.createElement('div'); t.className = 'typing'; t.innerHTML = '<i></i><i></i><i></i>'; $('thread').appendChild(t); $('thread').scrollTop = $('thread').scrollHeight; }
    if (!on && t) t.remove();
  }

  async function sendText(text, lang) {
    text = String(text || '').trim();
    if (!text || state.busy) return;
    state.busy = true; $('mic').classList.add('busy');
    addMsg('user', esc(text));
    typing(true);
    try {
      const res = await fetch('/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, session: state.session, lang }) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Something went wrong');
      state.session = out.session; state.lastTurn = out;
      typing(false);
      renderTurn(out);
      speak(out.speak, out.lang);
    } catch (e) {
      typing(false);
      addMsg('system', `⚠ ${esc(e.message)}. If money is gone, call 1930 now.`);
    } finally { state.busy = false; $('mic').classList.remove('busy'); }
  }

  function renderTurn(o) {
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.innerHTML = `<span>${esc(o.lang_name)} · ${o.mode === 'llm' ? 'AI decision' : 'rules'}</span>`;
    const replay = document.createElement('button'); replay.type = 'button'; replay.textContent = '▶ Suno';
    replay.onclick = () => speak(o.speak, o.lang);
    meta.appendChild(replay);
    addMsg('bot', `${esc(o.reply)}${o.next_question ? `<span class="q">${esc(o.next_question)}</span>` : ''}`, meta);
    showLang(o.lang_name);
    document.documentElement.lang = o.lang === 'hi-en' ? 'hi' : (o.lang || 'en').slice(0, 2);

    // verdict
    const v = $('verdictCard');
    v.className = `card verdict ${o.verdict}`;
    $('verdictTag').textContent = VERDICT_TEXT[o.verdict] || o.verdict;
    $('confidence').textContent = o.verdict === 'unclear' ? '' : `${Math.round((o.confidence || 0) * 100)}% sure`;
    $('verdictType').textContent = o.verdict === 'not_scam' ? 'No clear scam signs' : o.scam_label;
    $('stageLine').textContent = STAGE_TEXT[o.stage] || '';
    $('flags').innerHTML = (o.red_flags || []).map((f) => `<li>⚑ ${esc(f)}</li>`).join('');

    // clock
    if (o.stage === 'money_lost') {
      if (typeof o.facts.minutes_ago === 'number') state.incidentAt = Date.now() - o.facts.minutes_ago * 60000;
      else if (!state.incidentAt) state.incidentAt = Date.now();
      $('clockCard').hidden = false; startClock();
    }

    // facts
    const keys = Object.keys(FACT_LABELS).filter((k) => o.facts[k] !== undefined || (o.missing || []).includes(k));
    if (keys.length) {
      $('factsCard').hidden = false;
      const prev = state.prevFacts || {};
      $('facts').innerHTML = keys.map((k) => {
        const val = o.facts[k];
        const has = val !== undefined && val !== null && val !== '';
        const shown = !has ? 'needed' : k.startsWith('amount') ? `₹${Number(val).toLocaleString('en-IN')}` : k === 'minutes_ago' ? agoText(val) : esc(val);
        const fresh = has && prev[k] !== val ? ' fresh' : '';
        return `<dt>${FACT_LABELS[k]}</dt><dd class="${has ? '' : 'missing'}${fresh}">${shown}</dd>`;
      }).join('');
      state.prevFacts = { ...o.facts };
    }

    // plan
    if (o.plan?.length) {
      $('planCard').hidden = false;
      const byId = Object.fromEntries((o.sources || []).map((s) => [s.id, s]));
      $('plan').innerHTML = o.plan.map((p) => {
        const s = p.source_id && byId[p.source_id];
        return `<li>${esc(p.step)}${s ? ` <a class="src" href="${esc(s.url)}" target="_blank" rel="noopener">source</a>` : ''}</li>`;
      }).join('');
    }

    // drafts
    if (o.drafts) { $('draftsCard').hidden = false; showDraft(); }

    // sources
    if (o.sources?.length) {
      $('sourcesCard').hidden = false;
      $('sources').innerHTML = o.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.source_title || s.title)}</a></li>`).join('');
    }
  }

  function agoText(m) { if (m < 60) return `${Math.round(m)} min ago`; if (m < 1440) return `${Math.round(m / 60)} h ago`; return `${Math.round(m / 1440)} day(s) ago`; }
  function showLang(name) { if (!name) return; const b = $('langBadge'); b.hidden = false; b.textContent = `🗣 ${name} detected — replying in ${name}`; }

  function startClock() {
    clearInterval(state.clockTimer);
    const tick = () => {
      const s = Math.max(0, Math.floor((Date.now() - state.incidentAt) / 1000));
      const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      $('clockTime').textContent = `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    };
    tick(); state.clockTimer = setInterval(tick, 1000);
  }

  // ---------- drafts ----------
  function showDraft() {
    const d = state.lastTurn?.drafts; if (!d) return;
    $('draftText').textContent = d[state.tab] || '';
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  }
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.tab; showDraft(); }));
  $('copyDraft').onclick = async () => { try { await navigator.clipboard.writeText($('draftText').textContent); $('copyDraft').textContent = 'Copied ✓'; setTimeout(() => ($('copyDraft').textContent = 'Copy'), 1500); } catch { selectDraft(); } };
  $('printDraft').onclick = () => {
    const w = window.open('', '_blank'); if (!w) return;
    w.document.write(`<title>Fraud Saathi draft</title><pre style="white-space:pre-wrap;font:14px/1.6 Georgia,serif;max-width:720px;margin:40px auto">${esc($('draftText').textContent)}</pre>`);
    w.document.close(); w.focus(); w.print();
  };
  $('shareDraft').onclick = async () => {
    const text = $('draftText').textContent;
    if (navigator.share) { try { await navigator.share({ title: 'Fraud complaint draft', text }); } catch {} }
    else { selectDraft(); addMsg('system', 'Sharing not supported here — the draft is selected, copy it.'); }
  };
  function selectDraft() { const r = document.createRange(); r.selectNodeContents($('draftText')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  // ---------- speaking ----------
  function stopSpeaking() {
    if (state.audio) { state.audio.pause(); state.audio = null; }
    window.speechSynthesis?.cancel();
    $('stopSpeak').hidden = true;
  }
  async function speak(text, lang) {
    stopSpeaking();
    if (!text) return;
    $('stopSpeak').hidden = false;
    if (state.status && !state.status.tts.startsWith('browser')) {
      try {
        const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang }) });
        if (!res.ok) throw new Error('tts');
        const url = URL.createObjectURL(await res.blob());
        state.audio = new Audio(url);
        state.audio.onended = () => { $('stopSpeak').hidden = true; URL.revokeObjectURL(url); };
        await state.audio.play();
        return;
      } catch { /* fall through to browser voice */ }
    }
    if (!window.speechSynthesis) { $('stopSpeak').hidden = true; return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'hi-en' ? 'hi-IN' : (lang || 'hi-IN');
    const voice = speechSynthesis.getVoices().find((v) => v.lang === u.lang) || speechSynthesis.getVoices().find((v) => v.lang.startsWith(u.lang.slice(0, 2)));
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.onend = () => { $('stopSpeak').hidden = true; };
    speechSynthesis.speak(u);
  }
  $('stopSpeak').onclick = stopSpeaking;

  // ---------- listening ----------
  function getRecognizer() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }

  async function micClick() {
    stopSpeaking();
    const useGnani = state.status?.auto_language;
    if (useGnani) return state.recorder ? finishRecording() : startRecording();
    const R = getRecognizer();
    if (!R) { $('typeInput').focus(); addMsg('system', 'Voice needs a Gnani key or the Chrome browser. Please type instead.'); return; }
    if (state.recognizer) { state.recognizer.stop(); return; }
    const rec = new R(); state.recognizer = rec;
    rec.lang = $('speechLang').value; rec.interimResults = false; rec.maxAlternatives = 1;
    setMicUI(true);
    rec.onresult = (e) => { const t = e.results[0][0].transcript; sendText(t); };
    rec.onerror = (e) => addMsg('system', `Mic error: ${esc(e.error)}. You can type instead.`);
    rec.onend = () => { state.recognizer = null; setMicUI(false); };
    rec.start();
  }

  async function startRecording() {
    try {
      state.recorder = new WavRecorder({
        onLevel: (l) => $('mic').style.setProperty('--level', l.toFixed(2)),
        onAutoStop: () => finishRecording(),
      });
      await state.recorder.start();
      setMicUI(true);
      state.recTimer = setInterval(() => {
        const s = Math.floor((Date.now() - state.recorder.startedAt) / 1000);
        $('micLabel').innerHTML = `Sun raha hoon… ${28 - s}s<br><small>Tap again to send</small>`;
      }, 250);
    } catch (e) {
      state.recorder = null;
      addMsg('system', `Microphone blocked (${esc(e.message)}). Allow mic access, or type below.`);
    }
  }

  async function finishRecording() {
    const rec = state.recorder; if (!rec || !rec.recording) return;
    clearInterval(state.recTimer);
    state.recorder = null; setMicUI(false);
    const { blob, seconds } = await rec.stop();
    if (seconds < 0.8) { addMsg('system', 'Kuch sunai nahi diya. Phir se boliye.'); return; }
    $('mic').classList.add('busy'); $('micLabel').innerHTML = 'Samajh raha hoon…<br><small>Detecting language</small>';
    try {
      const res = await fetch('/api/stt', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: blob });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'STT failed');
      if (!out.transcript?.trim()) { addMsg('system', 'Kuch sunai nahi diya. Phir se boliye.'); return; }
      showLang(out.lang_name);
      $('mic').classList.remove('busy');
      await sendText(out.transcript, out.lang);
    } catch (e) {
      addMsg('system', `Could not understand the audio (${esc(e.message)}). Please type, or try again.`);
    } finally { $('mic').classList.remove('busy'); resetMicLabel(); }
  }

  function setMicUI(on) { $('mic').classList.toggle('recording', on); if (!on) resetMicLabel(); else if (!state.status?.auto_language) $('micLabel').innerHTML = 'Sun raha hoon…<br><small>Speak now</small>'; }
  function resetMicLabel() { $('micLabel').innerHTML = 'Dabaiye aur boliye<br><small>Tap to speak · tap again to send</small>'; $('mic').style.setProperty('--level', 0); }

  // ---------- wiring ----------
  $('mic').addEventListener('click', micClick);
  $('typeForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('typeInput').value; $('typeInput').value = ''; sendText(v); });
  document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => sendText(DEMOS[b.dataset.demo])));
  $('reset').addEventListener('click', () => {
    stopSpeaking(); clearInterval(state.clockTimer);
    Object.assign(state, { session: {}, lastTurn: null, incidentAt: null, prevFacts: null });
    $('thread').innerHTML = '<div class="msg system">New case started.</div>';
    ['clockCard', 'factsCard', 'planCard', 'draftsCard', 'sourcesCard', 'langBadge'].forEach((id) => ($(id).hidden = true));
    const v = $('verdictCard'); v.className = 'card verdict empty';
    $('verdictTag').textContent = 'Waiting'; $('confidence').textContent = ''; $('verdictType').textContent = 'Your case will appear here'; $('stageLine').textContent = 'Speak or type to begin.'; $('flags').innerHTML = '';
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') stopSpeaking(); });
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => {};

  loadStatus();
})();
