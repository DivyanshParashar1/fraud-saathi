(() => {
  const $ = (id) => document.getElementById(id);
  const state = { session: {}, status: null, lastTurn: null, recorder: null, recognizer: null, audio: null, clockTimer: null, incidentAt: null, tab: 'complaint', busy: false, micState: 'idle', noVoice: false, retry: null, sourceCount: 0 };

  const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
  const DEMOS = {
    arrest: 'Video call pe ek aadmi police ki uniform mein hai, bol raha hai main digital arrest mein hoon, mere naam pe parcel mein drugs mile hain. Keh raha hai ghar se bahar mat jao aur verification ke liye 2 lakh RBI account mein bhejo. Woh abhi bhi call pe hai.',
    kyc: 'Ek aadmi ne phone kiya bola SBI se hoon, KYC update nahi kiya to account band ho jayega. Maine OTP bata diya aur mere 38 hazaar kat gaye, abhi 10 minute pehle. Number tha 9876501234.',
    task: 'मुझे टेलीग्राम पर पार्ट टाइम जॉब का मैसेज आया, यूट्यूब वीडियो लाइक करने का टास्क था। पहले 200 रुपये मिले, फिर बोले निवेश करो तो मुनाफा डबल होगा। मैंने यूपीआई से 45000 रुपये भेज दिए, अब वो और पैसे मांग रहे हैं।',
    qr: 'Someone on OLX says he is an army officer and wants to buy my sofa. He sent a QR code on WhatsApp and says I have to scan it and enter my UPI PIN to receive the payment of 12,000 rupees.',
  };

  const FACT_KEYS = ['amount', 'amount_demanded', 'minutes_ago', 'bank_name', 'payment_method', 'transaction_id', 'suspect_phone', 'suspect_upi', 'suspect_link_or_app', 'platform', 'victim_name', 'victim_city'];
  const STAGE_KEYS = ['ongoing', 'money_lost', 'no_loss_yet', 'unknown'];

  // ---------- localisation ----------
  // Labels follow the language of the last reply; 'hi-en' (Hinglish) is the default first screen.
  const I18N = window.FS_I18N;
  const curLang = () => state.lastTurn?.lang || 'hi-en';
  const t = (k) => { const d = I18N[curLang()] || I18N.en; return d[k] ?? I18N.en[k]; };
  const htmlLang = (l) => (l === 'hi-en' ? 'hi-Latn' : l || 'en');
  function applyLabels() {
    document.documentElement.lang = htmlLang(curLang());
    document.querySelectorAll('[data-i18n]').forEach((el) => { const v = t(el.dataset.i18n); if (typeof v === 'string') el.textContent = v; });
    $('typeInput').placeholder = t('placeholder'); $('typeInput').setAttribute('aria-label', t('typeAria'));
    setMic(state.micState);
    if (state.lastTurn?.drafts) $('draftsSummary').textContent = t('draftsSummary');
    if (state.lastTurn?.sources?.length) $('sourcesSummary').textContent = t('sourcesSummary')(state.sourceCount || 0);
  }

  // ---------- mic states ----------
  // idle -> listening -> thinking -> speaking -> idle (works for Gnani, browser speech and typed input)
  function setMic(st) {
    state.micState = st;
    const m = $('mic'); m.dataset.state = st;
    const main = st === 'idle' && state.noVoice ? t('micUnsupported') : t({ idle: 'micIdle', listening: 'micListening', thinking: 'micThinking', speaking: 'micSpeaking' }[st]);
    const sub = st === 'idle' && state.noVoice ? t('micUnsupportedSub') : t({ idle: 'micIdleSub', listening: 'micListeningSub', thinking: 'micThinkingSub', speaking: 'micSpeakingSub' }[st]);
    $('micMain').textContent = main; $('micSub').textContent = sub;
    $('micLabel').dataset.state = st;
    m.setAttribute('aria-pressed', String(st === 'listening' || st === 'speaking'));
    m.setAttribute('aria-label', sub ? `${main}. ${sub}` : main);
    m.setAttribute('aria-disabled', String(st === 'thinking'));
    if (st !== 'listening') m.style.setProperty('--level', 0);
  }

  // ---------- status ----------
  async function loadStatus() {
    try {
      const s = await (await fetch('/api/status')).json();
      state.status = s;
      const live = !!s.auto_language;
      $('voiceLine').textContent = live ? 'Voice: on' : "Voice AI: key not set — using phone's voice";
      $('voiceLine').className = `voice-line ${live ? 'on' : 'off'}`;
      if (DEBUG) document.querySelectorAll('.debug-only').forEach((el) => (el.hidden = false));
      setPill('pill-stt', s.stt.startsWith('gnani') ? 'STT: Gnani Prisma v3' : 'STT: browser', s.stt.startsWith('gnani'));
      setPill('pill-llm', s.llm.includes('rules') ? 'Decider: rules (no key)' : `Decider: ${s.llm.split('/').pop()}`, !s.llm.includes('rules'));
      setPill('pill-tts', s.tts.startsWith('browser') ? 'TTS: browser' : 'TTS: Gnani Timbre', !s.tts.startsWith('browser'));
      $('fallbackLang').hidden = s.auto_language;
      if (!s.auto_language && !getRecognizer()) { state.noVoice = true; setMic(state.micState); }
    } catch { setPill('pill-stt', 'Server offline', false); $('voiceLine').textContent = 'Server offline'; }
  }
  function setPill(id, text, live) { const el = $(id); el.textContent = text; el.className = `pill debug-only ${live ? 'live' : 'fallback'}`; el.hidden = !DEBUG; }

  // ---------- conversation ----------
  function hideHello() { $('hello')?.remove(); }
  function addMsg(role, html, extra, lang) {
    hideHello();
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    if (lang) div.lang = htmlLang(lang);
    div.innerHTML = html;
    if (extra) div.appendChild(extra);
    $('thread').appendChild(div);
    $('thread').scrollTop = $('thread').scrollHeight;
    return div;
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function typing(on) {
    let t = document.querySelector('.typing');
    if (on && !t) { t = document.createElement('div'); t.className = 'typing'; t.setAttribute('aria-hidden', 'true'); t.innerHTML = '<i></i><i></i><i></i>'; $('thread').appendChild(t); $('thread').scrollTop = $('thread').scrollHeight; }
    if (!on && t) t.remove();
  }

  // Friendly, localised errors. Always repeats the 1930 line and offers Retry.
  function errKind(e) {
    const n = [e?.error, e?.name, e?.message].filter(Boolean).join(' ') || String(e || '');
    if (/not-?allowed|permission|denied|service-not-allowed/i.test(n)) return 'errDenied';
    if (/no-speech/i.test(n)) return 'errNoSpeech';
    if (/audio-capture|NotFound|DevicesNotFound|NotReadable/i.test(n)) return 'errCapture';
    if (/network|failed to fetch|load failed|NetworkError/i.test(n)) return 'errNetwork';
    return null;
  }
  function showError(kind, retryFn) {
    document.querySelectorAll('.msg .retry').forEach((b) => b.remove());
    state.retry = retryFn || null;
    const div = addMsg('system error', `<span aria-hidden="true">⚠</span> ${esc(t(kind))} ${esc(t('call1930'))}`);
    if (retryFn) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'retry'; b.textContent = t('retry');
      b.onclick = () => { b.remove(); retryFn(); };
      div.appendChild(b);
    }
    if (kind === 'errDenied' || kind === 'errUnsupported' || kind === 'errCapture') $('typeInput').focus();
  }

  async function sendText(text, lang, isRetry) {
    text = String(text || '').trim();
    if (!text || state.busy) return;
    state.busy = true; setMic('thinking');
    if (!isRetry) addMsg('user', esc(text));
    typing(true);
    try {
      const res = await fetch('/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, session: state.session, lang }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'server');
      state.session = out.session; state.lastTurn = out;
      typing(false);
      renderTurn(out);
      state.busy = false;
      setMic('idle');
      speak(out.speak, out.lang);
    } catch (e) {
      typing(false);
      state.busy = false; setMic('idle');
      showError(errKind(e) || 'errServer', () => sendText(text, lang, true));
    } finally { state.busy = false; }
  }

  function renderTurn(o) {
    applyLabels();
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.innerHTML = `<span>${esc(o.lang_name)} · ${o.mode === 'llm' ? esc(t('ai')) : esc(t('rules'))}</span>`;
    const replay = document.createElement('button'); replay.type = 'button'; replay.innerHTML = `<span aria-hidden="true">▶</span> ${esc(t('replay'))}`;
    replay.onclick = () => speak(o.speak, o.lang);
    meta.appendChild(replay);
    addMsg('bot', `${esc(o.reply)}${o.next_question ? `<span class="q">${esc(o.next_question)}</span>` : ''}`, meta, o.lang);
    showLang(o.lang_name);

    // verdict
    const v = $('verdictCard');
    v.className = `card verdict ${o.verdict}`;
    $('verdictTag').textContent = t(o.verdict) || o.verdict;
    $('confidence').textContent = o.verdict === 'unclear' ? '' : `${Math.round((o.confidence || 0) * 100)}${t('sure')}`;
    $('verdictType').textContent = o.verdict === 'not_scam' ? t('noScam') : o.scam_label;
    $('stageLine').textContent = STAGE_KEYS.includes(o.stage) ? t(`stage_${o.stage}`) : '';
    $('flags').innerHTML = (o.red_flags || []).map((f) => `<li><span aria-hidden="true">⚑</span> ${esc(f)}</li>`).join('');

    // clock
    if (o.stage === 'money_lost') {
      if (typeof o.facts.minutes_ago === 'number') state.incidentAt = Date.now() - o.facts.minutes_ago * 60000;
      else if (!state.incidentAt) state.incidentAt = Date.now();
      $('clockCard').hidden = false; startClock();
    }

    // facts
    const labels = t('facts');
    const keys = FACT_KEYS.filter((k) => o.facts[k] !== undefined || (o.missing || []).includes(k));
    if (keys.length) {
      $('factsCard').hidden = false;
      const prev = state.prevFacts || {};
      $('facts').innerHTML = keys.map((k) => {
        const val = o.facts[k];
        const has = val !== undefined && val !== null && val !== '';
        const shown = !has ? esc(t('needed')) : k.startsWith('amount') ? `₹${Number(val).toLocaleString('en-IN')}` : k === 'minutes_ago' ? esc(t('ago')(val)) : esc(val);
        const fresh = has && prev[k] !== val ? ' fresh' : '';
        return `<dt>${esc(labels[k])}</dt><dd class="${has ? '' : 'missing'}${fresh}">${shown}</dd>`;
      }).join('');
      state.prevFacts = { ...o.facts };
    }

    // plan
    if (o.plan?.length) {
      $('planCard').hidden = false;
      const byId = Object.fromEntries((o.sources || []).map((s) => [s.id, s]));
      $('plan').innerHTML = o.plan.map((p) => {
        const s = p.source_id && byId[p.source_id];
        return `<li>${esc(p.step)}${s ? ` <a class="src" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(t('sourceLink'))}</a>` : ''}</li>`;
      }).join('');
    }

    // drafts (collapsed by default; summary says they are ready)
    if (o.drafts) { $('draftsCard').hidden = false; $('draftsSummary').textContent = t('draftsSummary'); showDraft(); }

    // sources (collapsed by default)
    if (o.sources?.length) {
      state.sourceCount = o.sources.length;
      $('sourcesCard').hidden = false;
      $('sourcesSummary').textContent = t('sourcesSummary')(o.sources.length);
      $('sources').innerHTML = o.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.source_title || s.title)}</a></li>`).join('');
    }
  }

  function showLang(name) { if (!name) return; const b = $('langBadge'); b.hidden = false; b.innerHTML = `<span aria-hidden="true">🗣</span> ${esc(t('badge')(name))}`; }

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
    $('draftText').setAttribute('aria-labelledby', `tab-${state.tab}`);
    document.querySelectorAll('.tabs button').forEach((b) => { const on = b.dataset.tab === state.tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  }
  const tabBtns = [...document.querySelectorAll('.tabs button')];
  tabBtns.forEach((b, i) => {
    b.addEventListener('click', () => { state.tab = b.dataset.tab; showDraft(); });
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const n = tabBtns[(i + (e.key === 'ArrowRight' ? 1 : tabBtns.length - 1)) % tabBtns.length];
      state.tab = n.dataset.tab; showDraft(); n.focus();
    });
  });
  $('copyDraft').onclick = async () => { try { await navigator.clipboard.writeText($('draftText').textContent); $('copyDraft').textContent = t('copied'); setTimeout(() => ($('copyDraft').textContent = t('copy')), 1500); } catch { selectDraft(); } };
  $('printDraft').onclick = () => {
    const w = window.open('', '_blank'); if (!w) return;
    w.document.write(`<title>Fraud Saathi draft</title><pre style="white-space:pre-wrap;font:14px/1.6 Georgia,serif;max-width:720px;margin:40px auto">${esc($('draftText').textContent)}</pre>`);
    w.document.close(); w.focus(); w.print();
  };
  $('shareDraft').onclick = async () => {
    const text = $('draftText').textContent;
    if (navigator.share) { try { await navigator.share({ title: 'Fraud complaint draft', text }); } catch {} }
    else { selectDraft(); addMsg('system', esc(t('shareUnsupported'))); }
  };
  function selectDraft() { const r = document.createRange(); r.selectNodeContents($('draftText')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  // ---------- speaking ----------
  function speakingDone() { $('stopSpeak').hidden = true; if (state.micState === 'speaking') setMic('idle'); }
  function stopSpeaking() {
    if (state.audio) { state.audio.pause(); state.audio = null; }
    window.speechSynthesis?.cancel();
    speakingDone();
  }
  async function speak(text, lang) {
    stopSpeaking();
    if (!text) return;
    $('stopSpeak').hidden = false; setMic('speaking');
    if (state.status && !state.status.tts.startsWith('browser')) {
      try {
        const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang }) });
        if (!res.ok) throw new Error('tts');
        const url = URL.createObjectURL(await res.blob());
        state.audio = new Audio(url);
        state.audio.onended = () => { speakingDone(); URL.revokeObjectURL(url); };
        await state.audio.play();
        return;
      } catch { /* fall through to browser voice */ }
    }
    if (!window.speechSynthesis) { speakingDone(); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'hi-en' ? 'hi-IN' : (lang || 'hi-IN');
    const voice = speechSynthesis.getVoices().find((v) => v.lang === u.lang) || speechSynthesis.getVoices().find((v) => v.lang.startsWith(u.lang.slice(0, 2)));
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.onend = speakingDone; u.onerror = speakingDone;
    speechSynthesis.speak(u);
  }
  $('stopSpeak').onclick = stopSpeaking;

  // ---------- listening ----------
  function getRecognizer() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }

  async function micClick() {
    if (state.micState === 'thinking') return;
    if (state.micState === 'speaking') { stopSpeaking(); return; }  // label says "tap to stop"
    const useGnani = state.status?.auto_language;
    if (useGnani) return state.recorder ? finishRecording() : startRecording();
    const R = getRecognizer();
    if (!R) { showError('errUnsupported'); return; }
    if (state.recognizer) { state.recognizer.stop(); return; }
    const rec = new R(); state.recognizer = rec;
    let failed = false;
    rec.lang = $('speechLang').value; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = (e) => { const tx = e.results[0][0].transcript; state.recognizer = null; sendText(tx); };
    rec.onerror = (e) => { if (e.error === 'aborted') return; failed = true; setMic('idle'); showError(errKind(e) || 'errServer', micClick); };
    rec.onend = () => { state.recognizer = null; $('mic').classList.remove('recording'); if (!failed && !state.busy && state.micState === 'listening') setMic('idle'); };
    try { rec.start(); $('mic').classList.add('recording'); setMic('listening'); } catch (e) { state.recognizer = null; showError(errKind(e) || 'errServer', micClick); }
  }

  async function startRecording() {
    try {
      state.recorder = new WavRecorder({
        onLevel: (l) => $('mic').style.setProperty('--level', l.toFixed(2)),
        onAutoStop: () => finishRecording(),
      });
      await state.recorder.start();
      $('mic').classList.add('recording'); setMic('listening');
      state.recTimer = setInterval(() => {
        const s = Math.floor((Date.now() - state.recorder.startedAt) / 1000);
        $('micMain').textContent = `${t('micListening')} ${Math.max(0, 28 - s)}s`;
      }, 250);
    } catch (e) {
      state.recorder = null;
      showError(errKind(e) || 'errCapture', micClick);
    }
  }

  async function finishRecording() {
    const rec = state.recorder; if (!rec || !rec.recording) return;
    clearInterval(state.recTimer);
    state.recorder = null; $('mic').classList.remove('recording'); setMic('thinking');
    const { blob, seconds } = await rec.stop();
    if (seconds < 0.8) { setMic('idle'); showError('errNoSpeech', micClick); return; }
    try {
      const res = await fetch('/api/stt', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: blob });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'server');
      if (!out.transcript?.trim()) { setMic('idle'); showError('errNoSpeech', micClick); return; }
      showLang(out.lang_name);
      await sendText(out.transcript, out.lang);
    } catch (e) {
      setMic('idle');
      showError(errKind(e) || 'errStt', micClick);
    }
  }

  // ---------- wiring ----------
  function emptySubmit() {
    const f = $('typeForm'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
    $('typeInput').classList.add('invalid'); $('typeInput').setAttribute('aria-invalid', 'true');
    const h = $('typeHint'); h.textContent = t('emptyHint'); h.hidden = false;
    $('typeInput').focus();
    clearTimeout(state.hintTimer);
    state.hintTimer = setTimeout(clearHint, 4000);
  }
  function clearHint() { $('typeHint').hidden = true; $('typeInput').classList.remove('invalid'); $('typeInput').removeAttribute('aria-invalid'); }

  $('mic').addEventListener('click', micClick);
  $('typeInput').addEventListener('input', clearHint);
  $('typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('typeInput').value;
    if (!v.trim()) return emptySubmit();
    clearHint(); $('typeInput').value = ''; sendText(v);
  });
  document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => sendText(DEMOS[b.dataset.demo])));
  $('reset').addEventListener('click', () => {
    stopSpeaking(); clearInterval(state.clockTimer);
    Object.assign(state, { session: {}, lastTurn: null, incidentAt: null, prevFacts: null, retry: null, tab: 'complaint' });
    ['clockCard', 'factsCard', 'planCard', 'draftsCard', 'sourcesCard', 'langBadge'].forEach((id) => ($(id).hidden = true));
    $('draftsCard').open = false; $('sourcesCard').open = false;
    applyLabels();
    $('thread').innerHTML = `<div class="msg system">${esc(t('newCase'))}</div>`;
    const v = $('verdictCard'); v.className = 'card verdict empty';
    $('verdictTag').textContent = t('waiting'); $('confidence').textContent = ''; $('verdictType').textContent = t('waitTitle'); $('stageLine').textContent = t('waitStage'); $('flags').innerHTML = '';
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') stopSpeaking(); });
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => {};

  setMic('idle');
  applyLabels();
  loadStatus();
})();
