// Generates the demo-video voiceover with Gnani Timbre TTS (Indian voices), one mp3 per line.
// Usage:  node --env-file=.env tools/voiceover.js            # all lines
//         ONLY=N1,V1 node --env-file=.env tools/voiceover.js  # some lines
// Voices: set NARRATOR_VOICE / VICTIM_VOICE to voice names from your Gnani dashboard (defaults to TTS_VOICE / Shivani).
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tts, hasSpeech } from '../server/gnani.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const spec = JSON.parse(await readFile(path.join(root, 'docs/video/narration.json'), 'utf8'));
const outDir = path.join(root, 'docs/video/audio');
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;

if (!hasSpeech()) {
  console.error('GNANI_API_KEY not set. Run: node --env-file=.env tools/voiceover.js');
  process.exit(1);
}
await mkdir(outDir, { recursive: true });

let total = 0;
for (const line of spec.lines) {
  if (only && !only.has(line.id)) continue;
  const v = spec.voices[line.role];
  const voice = process.env[v.voice_env] || undefined;
  process.stdout.write(`${line.id} (${line.role}, ${v.lang}${voice ? `, ${voice}` : ''}) … `);
  try {
    const { audio } = await tts(line.text, v.lang, voice);
    const file = path.join(outDir, `${line.id}.mp3`);
    await writeFile(file, audio);
    total++;
    console.log(`ok → ${path.relative(root, file)} (${Math.round(audio.length / 1024)} KB)`);
  } catch (e) {
    console.log(`FAILED: ${e.message}`);
  }
}
console.log(`\n${total} clip(s) written to docs/video/audio/. Words in script: ${spec.lines.reduce((n, l) => n + l.text.split(/\s+/).length, 0)}.`);
