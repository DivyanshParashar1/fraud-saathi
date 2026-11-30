import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, extractFacts } from '../server/rules.js';

const POS = ['scam', 'likely_scam'];

test('Tamil: trading scam with money lost', () => {
  const c = classify('வாட்ஸ்அப் குழுவில் டிரேடிங் மூலம் அதிக லாபம் என்றார்கள், நான் 50000 ரூபாய் அனுப்பிவிட்டேன்');
  assert.equal(c.scam_type, 'investment_task');
  assert.equal(c.stage, 'money_lost');
  assert.equal(extractFacts('நான் 50000 ரூபாய் அனுப்பிவிட்டேன்').amount, 50000);
});

test('Tamil: police call ongoing, and negated loss', () => {
  const c = classify('போலீஸ் வீடியோ கால் மூலம் கைது செய்வோம் என்று மிரட்டுகிறார்கள், நான் இன்னும் அழைப்பில் இருக்கிறேன்');
  assert.equal(c.scam_type, 'digital_arrest');
  assert.equal(c.stage, 'ongoing');
  const n = classify('ஓடிபி கேட்டார்கள் கேவைசி என்று, நான் பணம் அனுப்பவில்லை');
  assert.equal(n.scam_type, 'kyc_otp');
  assert.notEqual(n.stage, 'money_lost');
});

test('Bengali: sextortion, money not given', () => {
  const c = classify('একজন আমার অশ্লীল ভিডিও ভাইরাল করে দেওয়ার হুমকি দিচ্ছে, ব্ল্যাকমেল করছে, আমি এখনও টাকা দিইনি');
  assert.equal(c.scam_type, 'sextortion');
  assert.notEqual(c.stage, 'money_lost');
});

test('Bengali: money gone from account, amount in taka', () => {
  const t = 'ওটিপি দিয়েছি আর আমার অ্যাকাউন্ট থেকে ৫০০০ টাকা কেটে নিয়েছে, কেওয়াইসি বলেছিল';
  const c = classify(t);
  assert.equal(c.scam_type, 'kyc_otp');
  assert.equal(c.stage, 'money_lost');
  assert.equal(extractFacts(t).amount, 5000);
  assert.equal(extractFacts('৩০০০ টাকা চলে গেছে').amount, 3000);
});

test('Marathi: QR scam with loss and Marathi amount', () => {
  const t = 'OLX वर खरेदीदाराने क्यूआर स्कॅन करायला सांगितला आणि माझ्या खात्यातून १५००० रुपये गेले';
  const c = classify(t);
  assert.equal(c.scam_type, 'upi_collect_qr');
  assert.equal(c.stage, 'money_lost');
  assert.equal(extractFacts(t).amount, 15000);
});

test('Marathi: ongoing threat and negated loss', () => {
  const c = classify('पोलीस आहे असे सांगून व्हिडिओ कॉल वर अटक करण्याची धमकी देत आहे, अजून कॉलवर आहे');
  assert.equal(c.scam_type, 'digital_arrest');
  assert.equal(c.stage, 'ongoing');
  const n = classify('केवायसी साठी ओटीपी मागितला, मी पैसे पाठवले नाहीत');
  assert.notEqual(n.stage, 'money_lost');
  assert.ok(POS.includes(n.verdict));
});

import { pack, fallbackTurn } from '../server/templates.js';
import { detectLanguage } from '../server/lang.js';

test('Tamil, Bengali and Marathi template packs mirror the English keys', () => {
  const en = pack('en-IN');
  for (const l of ['ta-IN', 'bn-IN', 'mr-IN']) {
    const p = pack(l);
    assert.equal(p.lang, l);
    assert.deepEqual(Object.keys(p.t), Object.keys(en.t));
    assert.deepEqual(Object.keys(p.t.q), Object.keys(en.t.q));
    assert.deepEqual(Object.keys(p.t.plan), Object.keys(en.t.plan));
    assert.deepEqual(Object.keys(p.labels), Object.keys(en.labels));
    assert.match(p.t.plan.call1930, /1930/);
    assert.match(p.t.plan.call1930, /cybercrime\.gov\.in/);
    assert.match(p.t.plan.escalate, /cms\.rbi\.org\.in/);
    const r = fallbackTurn({ lang: l, verdict: 'scam', scamType: 'kyc_otp', stage: 'money_lost', missing: ['amount'] });
    assert.match(r.reply, /1930/);
    assert.equal(detectLanguage(r.reply), l);
    assert.equal(r.lang_used, l);
    assert.ok(r.next_question);
  }
});

test('Hindi replies are not mistaken for Marathi', () => {
  const r = fallbackTurn({ lang: 'hi-IN', verdict: 'scam', scamType: 'kyc_otp', stage: 'money_lost', missing: [] });
  assert.equal(detectLanguage(r.reply), 'hi-IN');
  assert.equal(detectLanguage('मला काय करावे, माझ्या खात्यातून पैसे गेले'), 'mr-IN');
});
