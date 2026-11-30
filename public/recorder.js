// Records the microphone as 16 kHz mono 16-bit WAV (a format Gnani STT accepts in every browser,
// unlike MediaRecorder's webm). Stops automatically before the 30-second STT limit.
window.WavRecorder = class WavRecorder {
  constructor({ maxSeconds = 28, onLevel = () => {}, onAutoStop = () => {} } = {}) {
    this.maxSeconds = maxSeconds; this.onLevel = onLevel; this.onAutoStop = onAutoStop;
    this.chunks = []; this.recording = false;
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.rate = this.ctx.sampleRate;
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.node = this.ctx.createScriptProcessor(4096, 1, 1);
    this.chunks = []; this.samples = 0;
    this.node.onaudioprocess = (e) => {
      if (!this.recording) return;
      const data = e.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(data));
      this.samples += data.length;
      let sum = 0; for (let i = 0; i < data.length; i += 16) sum += data[i] * data[i];
      this.onLevel(Math.min(1, Math.sqrt(sum / (data.length / 16)) * 6));
      if (this.samples / this.rate >= this.maxSeconds) this.onAutoStop();
    };
    this.source.connect(this.node);
    this.node.connect(this.ctx.destination);
    this.recording = true;
    this.startedAt = Date.now();
  }

  async stop() {
    this.recording = false;
    try { this.node.disconnect(); this.source.disconnect(); } catch {}
    this.stream?.getTracks().forEach((t) => t.stop());
    await this.ctx?.close().catch(() => {});
    const merged = new Float32Array(this.samples);
    let off = 0; for (const c of this.chunks) { merged.set(c, off); off += c.length; }
    return { blob: this.encode(this.downsample(merged, this.rate, 16000), 16000), seconds: this.samples / this.rate };
  }

  downsample(buf, from, to) {
    if (from === to) return buf;
    const ratio = from / to; const out = new Float32Array(Math.floor(buf.length / ratio));
    for (let i = 0; i < out.length; i++) {
      const start = Math.floor(i * ratio), end = Math.min(buf.length, Math.floor((i + 1) * ratio));
      let s = 0; for (let j = start; j < end; j++) s += buf[j];
      out[i] = s / Math.max(1, end - start);
    }
    return out;
  }

  encode(samples, rate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2); const v = new DataView(buffer);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
    let o = 44; for (let i = 0; i < samples.length; i++, o += 2) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return new Blob([buffer], { type: 'audio/wav' });
  }
};
