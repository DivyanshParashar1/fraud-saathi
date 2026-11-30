// Fallback wording used when no LLM key is set (or the LLM fails). Hindi, Hinglish and English.
// Other detected languages fall back to English (the LLM path answers in every supported language).

const TYPE_LABEL = {
  'hi-IN': { digital_arrest: '"डिजिटल अरेस्ट" (नकली पुलिस/सीबीआई) स्कैम', kyc_otp: 'केवाईसी/ओटीपी स्कैम', fake_customer_care: 'नकली कस्टमर केयर स्कैम', upi_collect_qr: 'यूपीआई क्यूआर/कलेक्ट रिक्वेस्ट स्कैम', investment_task: 'टास्क/निवेश स्कैम', sextortion: 'ब्लैकमेल (सेक्सटॉर्शन) स्कैम', electricity_bill: 'नकली बिजली बिल स्कैम', lottery_prize: 'लॉटरी/इनाम स्कैम', loan_app: 'लोन ऐप उत्पीड़न', remote_access: 'स्क्रीन-शेयर ऐप स्कैम', fake_job: 'नकली नौकरी स्कैम', sim_swap: 'सिम स्वैप', general: 'ऑनलाइन धोखाधड़ी' },
  'hi-en': { digital_arrest: '"digital arrest" (nakli police/CBI) scam', kyc_otp: 'KYC/OTP scam', fake_customer_care: 'nakli customer care scam', upi_collect_qr: 'UPI QR / collect request scam', investment_task: 'task/investment scam', sextortion: 'blackmail (sextortion) scam', electricity_bill: 'nakli bijli bill scam', lottery_prize: 'lottery/inaam scam', loan_app: 'loan app harassment', remote_access: 'screen-share app scam', fake_job: 'nakli naukri scam', sim_swap: 'SIM swap', general: 'online fraud' },
  'en-IN': { digital_arrest: '"digital arrest" (fake police/CBI) scam', kyc_otp: 'KYC/OTP scam', fake_customer_care: 'fake customer-care scam', upi_collect_qr: 'UPI QR / collect-request scam', investment_task: 'task/investment scam', sextortion: 'sextortion (blackmail) scam', electricity_bill: 'fake electricity-bill scam', lottery_prize: 'lottery/prize scam', loan_app: 'illegal loan-app harassment', remote_access: 'screen-sharing app scam', fake_job: 'fake job scam', sim_swap: 'SIM swap', general: 'online fraud' },
};

const T = {
  'hi-IN': {
    ongoing: (l, da) => `यह ${l} है। अभी कॉल काटिए। पैसे मत भेजिए, और ओटीपी या पिन किसी को मत बताइए।${da ? ' पुलिस या सीबीआई कभी वीडियो कॉल पर गिरफ्तार नहीं करती।' : ''} अगर पैसे जा चुके हैं, तो तुरंत 1930 पर कॉल कीजिए।`,
    lost: (l) => `घबराइए मत, जल्दी रिपोर्ट करने से पैसे रोके जाने का मौका रहता है। यह ${l} लगता है। पहला काम: अभी 1930 पर कॉल कीजिए या cybercrime.gov.in पर रिपोर्ट कीजिए। फिर अपने बैंक को कॉल करके कार्ड और यूपीआई ब्लॉक कराइए।`,
    noloss: (l) => `यह ${l} जैसा लगता है। कुछ भी भेजिए मत, कोई लिंक या क्यूआर मत खोलिए, कोई ऐप इंस्टॉल मत कीजिए। उस नंबर को ब्लॉक कीजिए और Sanchar Saathi के Chakshu पर रिपोर्ट कर सकते हैं।`,
    unclear: () => 'मुझे थोड़ा और बताइए: किसने संपर्क किया, उन्होंने क्या मांगा, और क्या आपके पैसे गए हैं?',
    safe: () => 'इसमें स्कैम के साफ़ संकेत नहीं दिख रहे। फिर भी ओटीपी, पिन या पासवर्ड कभी किसी से शेयर मत कीजिए।',
    redacted: 'आपने ओटीपी या पिन बोला, मैंने उसे सेव नहीं किया। ये नंबर कभी किसी को मत बताइए, मुझे भी नहीं।',
    q: { amount: 'कितने पैसे गए?', bank_name: 'किस बैंक या यूपीआई ऐप से पैसे गए?', minutes_ago: 'यह कितनी देर पहले हुआ?', transaction_id: 'बैंक के मैसेज में 12 अंकों का ट्रांज़ैक्शन आईडी या UTR दिख रहा है?', payment_method: 'पैसे यूपीआई से गए, कार्ड से या नेट बैंकिंग से?', suspect_phone: 'जिस नंबर से कॉल या मैसेज आया था, वह नंबर बताइए।' },
    plan: { call1930: 'अभी 1930 पर कॉल कीजिए या cybercrime.gov.in पर "Report financial fraud" में शिकायत कीजिए।', bank: 'अपने बैंक को कॉल करके कार्ड/यूपीआई/नेट बैंकिंग ब्लॉक कराइए और लिखित शिकायत दीजिए।', evidence: 'स्क्रीनशॉट, बैंक SMS, ट्रांज़ैक्शन आईडी और ठग का नंबर संभालकर रखिए। कुछ भी डिलीट मत कीजिए।', hangup: 'कॉल काटिए और उस नंबर को ब्लॉक कीजिए।', nopay: 'कोई पैसा मत भेजिए, कोई ओटीपी/पिन मत बताइए।', chakshu: 'Sanchar Saathi पोर्टल के Chakshu पर संदिग्ध कॉल/मैसेज रिपोर्ट कीजिए।', escalate: 'अगर बैंक से तय समय में हल नहीं मिलता (आम तौर पर 30 दिन, कुछ मामलों में ज़्यादा), तो RBI ओम्बड्समैन (cms.rbi.org.in) पर शिकायत कर सकते हैं।', police: 'धमकी या ब्लैकमेल हो तो नज़दीकी पुलिस स्टेशन में भी शिकायत कीजिए।' },
  },
  'hi-en': {
    ongoing: (l, da) => `Ye ${l} hai. Abhi call kaatiye. Paise mat bhejiye, aur OTP ya PIN kisi ko mat bataiye.${da ? ' Police ya CBI kabhi video call pe arrest nahi karti.' : ''} Agar paise chale gaye hain, to turant 1930 pe call kariye.`,
    lost: (l) => `Ghabraiye mat, jaldi report karne se paise roke jaane ka mauka rehta hai. Ye ${l} lagta hai. Pehla kaam: abhi 1930 pe call kariye ya cybercrime.gov.in pe report kariye. Phir apne bank ko call karke card aur UPI block karaiye.`,
    noloss: (l) => `Ye ${l} jaisa lagta hai. Kuch bhi bhejiye mat, koi link ya QR mat kholiye, koi app install mat kariye. Us number ko block kariye, aur Sanchar Saathi ke Chakshu pe report kar sakte hain.`,
    unclear: () => 'Mujhe thoda aur bataiye: kisne contact kiya, unhone kya maanga, aur kya aapke paise gaye hain?',
    safe: () => 'Isme scam ke saaf signal nahi dikh rahe. Phir bhi OTP, PIN ya password kabhi kisi ko share mat kariye.',
    redacted: 'Aapne OTP ya PIN bola, maine use save nahi kiya. Ye number kabhi kisi ko mat bataiye, mujhe bhi nahi.',
    q: { amount: 'Kitne paise gaye?', bank_name: 'Kaunse bank ya UPI app se paise gaye?', minutes_ago: 'Ye kitni der pehle hua?', transaction_id: 'Bank ke SMS mein 12 digit ka transaction ID ya UTR dikh raha hai?', payment_method: 'Paise UPI se gaye, card se ya net banking se?', suspect_phone: 'Jis number se call ya message aaya tha, wo number bataiye.' },
    plan: { call1930: 'Abhi 1930 pe call kariye ya cybercrime.gov.in pe "Report financial fraud" mein complaint kariye.', bank: 'Apne bank ko call karke card/UPI/net banking block karaiye aur likhit complaint dijiye.', evidence: 'Screenshots, bank SMS, transaction ID aur thug ka number sambhal ke rakhiye. Kuch delete mat kariye.', hangup: 'Call kaatiye aur us number ko block kariye.', nopay: 'Koi paisa mat bhejiye, koi OTP/PIN mat bataiye.', chakshu: 'Sanchar Saathi portal ke Chakshu pe suspicious call/message report kariye.', escalate: 'Agar bank se tay samay mein hal nahi milta (aam taur pe 30 din, kuch cases mein zyada), to RBI Ombudsman (cms.rbi.org.in) pe complaint kar sakte hain.', police: 'Dhamki ya blackmail ho to nazdeeki police station mein bhi complaint kariye.' },
  },
  'en-IN': {
    ongoing: (l, da) => `This is a ${l}. Hang up now. Do not send money, and never share an OTP or PIN.${da ? ' Police and the CBI never arrest anyone over a video call.' : ''} If money has already gone, call 1930 immediately.`,
    lost: (l) => `Stay calm. Reporting fast gives the best chance of the money being held. This looks like a ${l}. First: call 1930 now or report at cybercrime.gov.in. Then call your bank and block your card and UPI.`,
    noloss: (l) => `This looks like a ${l}. Don't send anything, don't open links or scan QR codes, and don't install any app they suggest. Block the number, and you can report it on Sanchar Saathi's Chakshu.`,
    unclear: () => 'Tell me a little more: who contacted you, what did they ask for, and has any money left your account?',
    safe: () => 'I don\'t see clear scam signs here. Still, never share an OTP, PIN or password with anyone.',
    redacted: 'You mentioned an OTP or PIN. I did not store it. Never share it with anyone, including me.',
    q: { amount: 'How much money was taken?', bank_name: 'Which bank or UPI app was the money taken from?', minutes_ago: 'How long ago did this happen?', transaction_id: 'Can you see a 12-digit transaction ID or UTR in the bank SMS?', payment_method: 'Did the money go by UPI, card or net banking?', suspect_phone: 'What number did the call or message come from?' },
    plan: { call1930: 'Call 1930 now, or file under "Report financial fraud" at cybercrime.gov.in.', bank: 'Call your bank to block your card/UPI/net banking and give a written complaint.', evidence: 'Keep screenshots, bank SMS, the transaction ID and the scammer\'s number. Delete nothing.', hangup: 'Hang up and block the number.', nopay: 'Send no money and share no OTP or PIN.', chakshu: 'Report the suspicious call or message on Sanchar Saathi (Chakshu).', escalate: 'If the bank does not resolve it in time (usually 30 days, longer where an RBI/NPCI timeline applies), you can complain to the RBI Ombudsman (cms.rbi.org.in).', police: 'If you are being threatened or blackmailed, also report at your nearest police station.' },
  },
};

export function pack(lang) {
  return T[lang] ? { t: T[lang], labels: TYPE_LABEL[lang], lang } : { t: T['en-IN'], labels: TYPE_LABEL['en-IN'], lang: 'en-IN' };
}

const NOTED = {
  'hi-IN': { more: 'ठीक है, नोट कर लिया।', done: 'ठीक है, सारी जानकारी मिल गई। आपकी शिकायत और बैंक को पत्र का ड्राफ्ट तैयार है, उसे cybercrime.gov.in पर या बैंक में दीजिए। 1930 पर कॉल ज़रूर कीजिए।' },
  'hi-en': { more: 'Theek hai, note kar liya.', done: 'Theek hai, saari details mil gayi. Aapki complaint aur bank letter ka draft taiyaar hai, use cybercrime.gov.in pe ya bank mein dijiye. 1930 pe call zaroor kariye.' },
  'en-IN': { more: 'Got it, noted.', done: 'Thanks, I have everything I need. Your complaint and bank letter drafts are ready: file them at cybercrime.gov.in and with your bank. Make sure you have called 1930.' },
};

export function fallbackTurn({ lang, verdict, scamType, stage, missing, redacted, followUp = false }) {
  const { t, labels, lang: used } = pack(lang);
  const label = labels[scamType] || labels.general;
  // On a follow-up in the same situation, don't repeat the whole briefing: acknowledge and ask the next thing.
  if (followUp) {
    const n = NOTED[used];
    const next = missing && missing.length ? t.q[missing[0]] : null;
    const base = fallbackTurn({ lang, verdict, scamType, stage, missing, redacted });
    return { ...base, reply: `${redacted ? `${t.redacted} ` : ''}${next ? n.more : n.done}`, next_question: next };
  }
  let reply;
  const plan = [];
  if (verdict === 'not_scam') reply = t.safe();
  else if (verdict === 'unclear' && stage === 'unknown') reply = t.unclear();
  else if (stage === 'money_lost') { reply = t.lost(label); plan.push(t.plan.call1930, t.plan.bank, t.plan.evidence, t.plan.escalate); }
  else if (stage === 'ongoing') { reply = t.ongoing(label, scamType === 'digital_arrest'); plan.push(t.plan.hangup, t.plan.nopay, t.plan.chakshu, t.plan.call1930); }
  else { reply = t.noloss(label); plan.push(t.plan.hangup, t.plan.nopay, t.plan.chakshu); }
  if (['sextortion', 'digital_arrest', 'loan_app'].includes(scamType)) plan.push(t.plan.police);
  if (redacted) reply = `${t.redacted} ${reply}`;
  const next = missing && missing.length ? t.q[missing[0]] : null;
  return { reply, next_question: next, plan: plan.map((step) => ({ step, source_id: null })), lang_used: used };
}

export function typeLabel(lang, type) {
  return pack(lang).labels[type] || pack(lang).labels.general;
}
