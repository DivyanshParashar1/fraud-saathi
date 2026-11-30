// Deterministic signals: scam-type keywords, money-lost / ongoing cues, fact extraction and redaction.
// Used (1) as hints and retrieval keys for the LLM and (2) as the full decision engine when no LLM key is set.

export const SCAM_TYPES = {
  digital_arrest: 'Digital arrest / fake police, CBI, customs or courier call',
  kyc_otp: 'KYC update / account-block OTP scam',
  fake_customer_care: 'Fake customer care / refund helpline',
  upi_collect_qr: 'UPI collect request or "scan QR to receive money"',
  investment_task: 'Investment, trading or task-based part-time job scam',
  sextortion: 'Sextortion / video-call blackmail',
  electricity_bill: 'Fake electricity bill disconnection',
  lottery_prize: 'Lottery, prize or KBC scam',
  loan_app: 'Illegal loan app harassment',
  remote_access: 'Remote-access app (AnyDesk/TeamViewer) scam',
  fake_job: 'Fake job offer with fees',
  sim_swap: 'SIM swap',
  general: 'Other / unclear fraud',
};

const KW = {
  digital_arrest: ['digital arrest', 'arrest', 'arrested', 'warrant', 'cbi', 'police', 'policeman', 'customs', 'narcotics', 'ncb', 'enforcement directorate', ' ed ', 'money laundering', 'video call', 'skype', 'courier', 'fedex', 'parcel', 'drugs', 'giraftar', 'giraftaar', 'thana', 'गिरफ्तार', 'गिरफ़्तार', 'पुलिस', 'सीबीआई', 'वीडियो कॉल', 'पार्सल', 'ड्रग्स', 'कस्टम', 'वारंट', 'போலீஸ்', 'காவல்துறை', 'கைது', 'சிபிஐ', 'வீடியோ கால்', 'பார்சல்', 'போதைப்பொருள்', 'சுங்க', 'পুলিশ', 'গ্রেফতার', 'গ্রেপ্তার', 'সিবিআই', 'ভিডিও কল', 'পার্সেল', 'ড্রাগ', 'কাস্টমস', 'अटक', 'वॉरंट', 'पोलीस', 'ड्रग्ज', 'कस्टम्स', 'व्हिडिओ कॉल', 'व्हिडीओ कॉल', 'पार्सल'],
  kyc_otp: ['kyc', 'otp', 'account block', 'account band', 'band ho jayega', 'band ho jaega', 'blocked', 'pan update', 'pan card update', 'aadhaar update', 'केवाईसी', 'ओटीपी', 'बंद हो जाएगा', 'ब्लॉक', 'खाता बंद', 'ஓடிபி', 'கேவைசி', 'கணக்கு முடக்க', 'அக்கவுண்ட் பிளாக்', 'ওটিপি', 'কেওয়াইসি', 'অ্যাকাউন্ট ব্লক', 'অ্যাকাউন্ট বন্ধ', 'অ্যাকাউন্ট বন্ধ', 'ব্লক হয়ে', 'केवायसी', 'खाते बंद', 'खाते ब्लॉक', 'खाते गोठ'],
  fake_customer_care: ['customer care', 'customer service', 'helpline number', 'refund', 'complaint number', 'google pe number', 'searched on google', 'कस्टमर केयर', 'रिफंड', 'கஸ்டமர் கேர்', 'ரீஃபண்ட்', 'ரீபண்ட்', 'কাস্টমার কেয়ার', 'রিফান্ড', 'कस्टमर केअर', 'परतावा'],
  upi_collect_qr: ['qr', 'scan', 'receive money', 'paise milenge', 'collect request', 'request bheja', 'pin daalo', 'pin dalo', 'enter pin to receive', 'olx', 'army officer', 'क्यूआर', 'स्कैन', 'पिन डाल', 'கியூஆர்', 'ஸ்கேன்', 'কিউআর', 'স্ক্যান', 'स्कॅन', 'क्यू आर', 'ओएलएक्स'],
  investment_task: ['task', 'telegram', 'part time', 'part-time', 'youtube like', 'like karne', 'review', 'rating', 'invest', 'investment', 'trading', 'stock tips', 'ipo', 'double', 'returns', 'profit', 'crypto', 'usdt', 'टास्क', 'निवेश', 'मुनाफा', 'ट्रेडिंग', 'टेलीग्राम', 'டிரேடிங்', 'ட்ரேடிங்', 'லாபம்', 'முதலீடு', 'டாஸ்க்', 'டெலிகிராம்', 'வாட்ஸ்அப் குழு', 'ট্রেডিং', 'লাভ', 'বিনিয়োগ', 'টাস্ক', 'টেলিগ্রাম', 'হোয়াটসঅ্যাপ গ্রুপ', 'ट्रेडिंग', 'नफा', 'गुंतवणूक', 'व्हॉट्सअॅप ग्रुप', 'व्हॉट्सॲप ग्रुप'],
  sextortion: ['nude', 'obscene', 'blackmail', 'viral kar', 'viral kar denge', 'sextortion', 'private video', 'morphed video', 'अश्लील', 'वायरल', 'ब्लैकमेल', 'न्यूड', 'ஆபாச', 'வைரல்', 'பிளாக்மெயில்', 'நிர்வாண', 'অশ্লীল', 'ভাইরাল', 'ব্ল্যাকমেল', 'নগ্ন', 'व्हायरल', 'ब्लॅकमेल', 'नग्न'],
  electricity_bill: ['electricity', 'bijli', 'light bill', 'power cut tonight', 'connection cut', 'connection kat', 'बिजली', 'कनेक्शन कट', 'बिल जमा', 'மின்சார', 'மின் கட்டணம்', 'மின் இணைப்பு', 'বিদ্যুৎ', 'বিদ্যুতের', 'वीज बिल', 'वीजपुरवठा', 'वीज कनेक्शन'],
  lottery_prize: ['lottery', 'kbc', 'kaun banega', 'prize', 'jeeta', 'jeet gaye', 'inam', 'inaam', 'lucky draw', 'gift jeet', 'you have won', 'you won ', 'i won ', 'gift voucher claim', 'claim your gift', 'claim gift', 'free gift', 'gift card claim', 'gift milega', 'gift fee', 'इनाम', 'लॉटरी', 'केबीसी', 'லாட்டரி', 'பரிசு', 'কேবিসি', 'লটারি', 'পুরস্কার', 'বাম্পার', 'बक्षीस', 'बक्षिस', 'पारितोषिक'],
  loan_app: ['loan app', 'instant loan', 'loan wale', 'contacts ko bhej', 'morph', 'harass', 'recovery agent', 'लोन ऐप', 'लोन', 'லோன் ஆப்', 'கடன் செயலி', 'கடன் ஆப்', 'লোন অ্যাপ', 'ঋণ অ্যাপ', 'লোন', 'லோன்', 'लोन अॅप', 'कर्ज अॅप', 'कर्ज'],
  remote_access: ['anydesk', 'any desk', 'teamviewer', 'team viewer', 'quicksupport', 'quick support', 'screen share', 'screen sharing', 'app download karwaya', 'apk', 'एनीडेस्क', 'எனிடெஸ்க்', 'ஸ்கிரீன் ஷேர்', 'এনিডেস্ক', 'স্ক্রিন শেয়ার', 'स्क्रीन शेअर', 'टीमव्ह्यूअर'],
  fake_job: ['job offer', 'registration fee', 'joining fee', 'naukri', 'job lagwa', 'work from home', 'नौकरी', 'रजिस्ट्रेशन फीस', 'வேலை வாய்ப்பு', 'பதிவு கட்டணம்', 'চাকরির অফার', 'চাকরি', 'রেজিস্ট্রেশন ফি', 'नोंदणी शुल्क', 'रजिस्ट्रेशन फी'],
  sim_swap: ['sim band', 'sim swap', 'esim', 'e-sim', 'network chala gaya', 'no network', 'सिम बंद', 'सिम', 'சிம்', 'সিম', 'सिम'],
};

const LOST = ['kat gaye', 'kat gaya', 'kat gya', 'kat liye', 'katt gaye', 'debit', 'debited', 'deducted', 'chale gaye', 'chala gaya', 'nikal gaye', 'nikal liye', 'transfer kar diya', 'transfer kiya', 'bhej diye', 'bhej diya', 'de diye', 'de diya', 'pay kar diya', 'paid', 'lost', 'gone from my account', 'took my money', 'withdrawn', 'कट गए', 'कट गया', 'चले गए', 'भेज दिए', 'भेज दिया', 'निकल गए', 'ट्रांसफर कर दिया', 'दे दिए', 'அனுப்பிவிட்டேன்', 'பணம் போய்', 'போய்விட்டது', 'போயிடுச்சு', 'எடுத்துவிட்டார்', 'எடுத்துவிட்டனர்', 'எடுத்துட்டாங்க', 'கொடுத்துவிட்டேன்', 'கழிக்கப்பட்ட', 'இழந்தேன்', 'টাকা কেটে', 'কেটে নিয়েছে', 'পাঠিয়ে দিয়েছি', 'চলে গেছে', 'খোয়া গেছে', 'দিয়ে দিয়েছি', 'पैसे गेले', 'रुपये गेले', 'कापले', 'पाठवले आहेत', 'पाठवून दिले', 'काढून घेतले', 'दिले आहेत'];
const ONGOING = ['abhi bhi', 'abhi call', 'call pe hai', 'line pe hai', 'call par hai', 'keh raha hai', 'bol raha hai', 'bol rahe hai', 'bol rahe hain', 'keh rahe', 'right now', 'still on the call', 'is on the call', 'is asking me', 'asking me to', 'ghar se bahar mat', 'don\'t leave', 'अभी भी', 'कॉल पर है', 'बोल रहा है', 'कह रहा है', 'बोल रहे हैं', 'இன்னும் அழைப்பில்', 'இப்போது அழைப்பில்', 'மிரட்டுகிறார்', 'மிரட்டுகின்றனர்', 'এখনও ফোনে', 'এখনো ফোনে', 'হুমকি দিচ্ছে', 'এখনও লাইনে', 'अजून कॉलवर', 'आत्ता कॉलवर', 'धमकी देत आहे', 'धमकावत आहे', 'धमकी देत आहेत'];
// Advisory or negated OTP/PIN talk ("never share your OTP", "OTP kisi ko mat do", "did not share any OTP") is not a scam signal.
const ADVISORY = /(?:never|do not|don'?t|dont|please do not|should not|shouldn'?t|did not|didn'?t|have not|haven'?t)\s+(?:ever\s+)?(?:share|give|tell|reveal|disclose)(?:d)?\s+(?:\S+\s+){0,3}?(?:otp|pin|password|cvv)s?\b(?:\s+(?:or|and|,)\s+(?:details|pin|password|cvv|otp)s?)?|(?:otp|pin|password|cvv|ओटीपी|पिन)(?:\s+\S+){0,4}\s+(?:kisi\s+(?:ko|se)\s+)?(?:mat|na|nahi|nahin)\s+(?:do|dena|batao|batana|bolo|bolna|share|dijiye|dijiyega|bataiye|bataiyega)|(?:kisi\s+(?:ko|se)\s+)?(?:otp|pin|password|ओटीपी|पिन)\s+(?:kisi\s+ko\s+)?(?:share\s+)?(?:nahi|mat)\s+(?:karna|karein|karo|do|dena|batana)|(?:ओटीपी|पिन)[^.]{0,30}(?:किसी\s+को\s+)?(?:मत|न)\s+(?:दो|दें|बताओ|बताएं|बताइए|देना|बताना)/g;
// Phrases that clearly describe a genuine, verified interaction. Only honoured when nothing else points to a loss or a live threat.
const STRONG_SAFE = /confirmed (?:it|that it|this) (?:was|is) (?:genuine|real|legit)|credited to my original payment method|(?:called|dialled|dialed|rang) the number (?:printed )?(?:on|at the back of) (?:my|the) (?:debit |credit |atm )?card|did not share any otp|bank (?:ne )?(?:confirm|confirmed) (?:kiya|that)|genuine hai/;
const SAFE = ['real bank', 'branch visit', 'my friend', 'genuine', 'verified on official'];

function norm(s) {
  return ' ' + String(s || '').toLowerCase().replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09E6)).replace(/[௦-௯]/g, (d) => String(d.charCodeAt(0) - 0x0BE6)).replace(/\s+/g, ' ') + ' ';
}

function count(text, list) {
  let n = 0; const hits = [];
  for (const k of list) if (text.includes(k)) { n++; hits.push(k.trim()); }
  return { n, hits };
}

export function classify(rawText) {
  const t0 = norm(rawText);
  // Keyword matching runs on text with advisory OTP talk removed; a traffic challan is not a police-arrest story.
  let t = t0.replace(ADVISORY, ' ');
  if (/challan|chalan|चालान/.test(t)) t = t.replace(/police|policeman|पुलिस|पोलीस/g, ' ');
  const strongSafe = STRONG_SAFE.test(t0);
  const scores = {};
  const signals = {};
  for (const [type, list] of Object.entries(KW)) {
    const { n, hits } = count(t, list);
    if (n) { scores[type] = n; signals[type] = hits; }
  }
  // OTP alone is a strong KYC/account signal only when no stronger story exists.
  let type = 'general', top = 0;
  for (const [k, v] of Object.entries(scores)) if (v > top) { type = k; top = v; }
  // "have not paid", "paise nahi bheje", "कोई पैसा नहीं गया" must not count as a loss.
  const negated = /(not|never|didn'?t|did not|haven'?t|have not)\s+(yet\s+)?(paid|sent|transferred|lost)\b|no money (was )?(taken|debited|lost|sent)|(paisa|paise|money|payment|rupay\w*|पैसा|पैसे)\s+(\S+\s+){0,2}(nahi|nahin|nhi|नहीं|नही)\s+(diya|diye|bheja|bheje|gaya|gaye|kata|kate|दिया|दिए|भेजा|भेजे|गया|गए|कटा|कटे)|कोई पैसा नहीं|(দিইনি|দেইনি|পাঠাইনি|পাঠাইনি|কেটে নেয়নি|যায়নি)|(கொடுக்கவில்லை|அனுப்பவில்லை|இழக்கவில்லை|போகவில்லை|எடுக்கவில்லை)|(दिले|दिलेले|पाठवले|पाठवलेले|गेले|गेलेले|कापले)\s+नाही(त)?/.test(t);
  // "lost my ATM card/phone/wallet/SIM" is a lost object, not lost money (unless a money word like debited also appears).
  const tl = t.replace(/\b(?:lost|lose|losing|misplaced)\s+(?:my|the|his|her|our|a)?\s*(?:atm\s+|debit\s+|credit\s+|pan\s+|aadhaar\s+|aadhar\s+|sim\s+)?(?:card|phone|mobile|wallet|sim|purse|bag|documents?|id)s?\b/g, ' ');
  const tl2 = tl.replace(/\b(?:card|phone|mobile|wallet|sim|purse|bag)s?\s+(?:is\s+|was\s+)?lost\b/g, ' ');
  const lostN = count(tl2, LOST).n;
  const lost = lostN > 0 && !(negated && lostN <= 1);
  const ongoing = count(t, ONGOING).n > 0;
  const safe = count(t, SAFE).n > 0;
  let verdict = 'unclear';
  if (top >= 2 || (top >= 1 && (lost || ongoing))) verdict = 'scam';
  else if (top === 1) verdict = 'likely_scam';
  else if (lost) verdict = 'likely_scam';
  if (safe && top === 0) verdict = 'not_scam';
  // A verified-genuine interaction with at most one weak keyword and no loss or live threat is not a scam.
  if (strongSafe && top <= 1 && !lost && !ongoing) { verdict = 'not_scam'; type = 'general'; top = 0; }
  const confidence = verdict === 'scam' ? Math.min(0.95, 0.6 + 0.1 * top) : verdict === 'likely_scam' ? 0.55 : verdict === 'not_scam' ? 0.5 : 0.3;
  const stage = lost ? 'money_lost' : ongoing ? 'ongoing' : top ? 'no_loss_yet' : 'unknown';
  return { verdict, scam_type: type, confidence, stage, signals: type === 'general' ? [] : signals[type] || [], all_scores: scores };
}

const NUM_WORDS = { ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10, bees: 20, pachees: 25, tees: 30, chalis: 40, pachas: 50, pachaas: 50, sau: 100,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'बीस': 20, 'तीस': 30, 'पचास': 50 };
const MULT = { hazaar: 1e3, hazar: 1e3, hajar: 1e3, thousand: 1e3, k: 1e3, lakh: 1e5, lac: 1e5, lakhs: 1e5, crore: 1e7, 'ஆயிரம்': 1e3, 'லட்சம்': 1e5, 'হাজার': 1e3, 'লাখ': 1e5, 'লক্ষ': 1e5, 'हज़ार': 1e3, 'हजार': 1e3, 'लाख': 1e5, 'करोड़': 1e7 };

function toNum(tok) {
  if (tok == null) return null;
  const clean = String(tok).replace(/,/g, '');
  if (/^\d+(\.\d+)?$/.test(clean)) return parseFloat(clean);
  return NUM_WORDS[clean] ?? null;
}

export function extractFacts(rawText) {
  const t = norm(rawText);
  const facts = {};
  // Amount: "38 hazaar", "₹38,000", "rs 5000", "2 lakh", "अड़तीस"(not handled) ...
  const firstValid = (re) => { for (const m of t.matchAll(re)) if (toNum(m[1]) != null) return m; return null; };
  // Several amounts can appear ("got Rs 200 first, then sent 45000"): keep the largest, which is almost always the loss.
  const amounts = [];
  for (const m of t.matchAll(/(?<![a-zऀ-ॿ])(\d[\d,]*(?:\.\d+)?|[a-zऀ-ॿ]+)\s*(hazaar|hazar|hajar|thousand|lakhs?|lac|crore|k|हज़ार|हजार|लाख|करोड़|ஆயிரம்|லட்சம்|হাজার|লাখ|লক্ষ)(?![a-z])/g)) {
    if (toNum(m[1]) != null) amounts.push(toNum(m[1]) * MULT[m[2]]);
  }
  for (const m of t.matchAll(/(?:₹|rs\.?|inr|rupees?|rupaye|rupay|रुपये|रुपए|ரூபாய்|ரூ\.?|টাকা)\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]{2,}(?:\.\d+)?)\s*(?:₹|rs\.?|rupees?|rupaye|rupay|रुपये|रुपए|रुपयांचे|रुपयाचे|रुपयां|ரூபாய்|ரூ|টাকা)/g)) {
    amounts.push(parseFloat((m[1] || m[2]).replace(/,/g, '')));
  }
  for (const m of t.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*l\b/g)) amounts.push(parseFloat(m[1].replace(/,/g, '')) * 1e5);
  for (const m of t.matchAll(/(dedh|डेढ़|sawa|सवा|dhai|ढाई)\s*(lakh|lac|लाख|hazaar|hazar|हज़ार|हजार)/g)) {
    const f = { dedh: 1.5, 'डेढ़': 1.5, sawa: 1.25, 'सवा': 1.25, dhai: 2.5, 'ढाई': 2.5 }[m[1]];
    amounts.push(f * (/(lakh|lac|लाख)/.test(m[2]) ? 1e5 : 1e3));
  }
  // A bare number right before a loss verb: "38000 kat gaye", "1,50,000 gaye", "debited 5000".
  const LOSSV = '(kat|katt|kate|gaye|gaya|gye|nikal|chale|chala|debit|debited|deducted|transfer|bhej|bheje|bheja|bhej diye|lost|कट|गए|गया|निकल|चले|भेज)';
  for (const m of t.matchAll(new RegExp(`(?<![\\d+])(\\d{1,3}(?:,\\d{2,3})+|\\d{3,8})(?![\\d])\\s*(?:rs|rupees?|rupaye|₹)?\\s*${LOSSV}`, 'g'))) {
    const n = m[1].replace(/,/g, ''); if (n.length !== 10 && n.length !== 12) amounts.push(parseFloat(n));
  }
  for (const m of t.matchAll(new RegExp(`(debited|deducted|lost|transferred|sent|paid)\\s+(?:rs\\.?|₹|inr)?\\s*(\\d{1,3}(?:,\\d{2,3})+|\\d{3,8})(?![\\d])`, 'g'))) {
    const n = m[2].replace(/,/g, ''); if (n.length !== 10 && n.length !== 12) amounts.push(parseFloat(n));
  }
  if (amounts.length) facts.amount = Math.round(Math.max(...amounts));
  // Time since incident
  const mins = firstValid(/(\d+|[a-zऀ-ॿ]+)\s+(minute|minutes|min|mins|minat|मिनट)(?![a-z])/g);
  const hrs = firstValid(/(\d+|[a-zऀ-ॿ]+)\s+(ghanta|ghante|hour|hours|hrs|घंटे|घंटा)(?![a-z])/g);
  if (mins) facts.minutes_ago = toNum(mins[1]);
  else if (hrs) facts.minutes_ago = toNum(hrs[1]) * 60;
  else if (/\b(abhi abhi|just now|abhi turant)\b|अभी अभी/.test(t)) facts.minutes_ago = 5;
  else if (/\b(kal|yesterday)\b| कल /.test(t)) facts.minutes_ago = 24 * 60;
  // Suspect phone, UPI ID, transaction reference (12-digit UPI RRN/UTR)
  const phone = t.replace(/(\d)[\s-](?=\d)/g, '$1').match(/(?:\+?91)?([6-9]\d{9})(?!\d)/);
  if (phone) facts.suspect_phone = phone[1];
  const upi = t.match(/\b([a-z0-9._-]{2,}@(?:ok)?[a-z]{2,}(?:bank|upi|axl|ibl|ybl|paytm|apl|sbi|icici|hdfc)?)\b/);
  if (upi && !/\.(com|in|org|net)$/.test(upi[1])) facts.suspect_upi = upi[1];
  const utr = t.match(/(?:utr|rrn|ref(?:erence)?|txn|transaction(?: id| no| number)?|ट्रांज़ैक्शन|यूटीआर)\D{0,20}(\d{12})(?!\d)/) || (!/(account|khata|खाता|a\/c)/.test(t) && t.match(/(?<!\d)(?!91[6-9]\d{9}(?!\d))(\d{12})(?!\d)/));
  if (utr) facts.transaction_id = utr[1];
  // Bank / payment rail
  const banks = [['sbi', 'State Bank of India'], ['state bank', 'State Bank of India'], ['स्टेट बैंक', 'State Bank of India'], ['एसबीआई', 'State Bank of India'], ['hdfc', 'HDFC Bank'], ['icici', 'ICICI Bank'], ['axis', 'Axis Bank'], ['pnb', 'Punjab National Bank'], ['punjab national', 'Punjab National Bank'], ['bank of baroda', 'Bank of Baroda'], ['bob', 'Bank of Baroda'], ['kotak', 'Kotak Mahindra Bank'], ['canara', 'Canara Bank'], ['union bank', 'Union Bank of India'], ['indusind', 'IndusInd Bank'], ['yes bank', 'Yes Bank'], ['idfc', 'IDFC FIRST Bank'], ['bank of india', 'Bank of India'], ['indian bank', 'Indian Bank'], ['airtel payments', 'Airtel Payments Bank'], ['paytm payments', 'Paytm Payments Bank']];
  for (const [k, v] of banks) if (t.includes(' ' + k) || t.includes(k + ' ')) { facts.bank_name = v; break; }
  if (/(upi|gpay|google pay|phonepe|phone pe|paytm|bhim|यूपीआई)/.test(t)) facts.payment_method = 'UPI';
  else if (/(credit card|debit card|card se|card details|कार्ड)/.test(t)) facts.payment_method = 'Card';
  else if (/(net ?banking|internet banking|नेट बैंकिंग)/.test(t)) facts.payment_method = 'Net banking';
  if (/(whatsapp|व्हाट्सएप)/.test(t)) facts.platform = 'WhatsApp';
  else if (/(telegram|टेलीग्राम)/.test(t)) facts.platform = 'Telegram';
  else if (/(video call|वीडियो कॉल|skype)/.test(t)) facts.platform = 'Video call';
  else if (/(sms|message|link)/.test(t)) facts.platform = 'SMS / link';
  else if (/(phone|call|कॉल|फोन)/.test(t)) facts.platform = 'Phone call';
  return facts;
}

// Never keep secrets: OTPs, PINs, CVVs, card and Aadhaar numbers are masked before anything is stored or sent to an LLM.
export function redact(text) {
  let flagged = false;
  // Normalise Devanagari digits so ४८२९१३ is caught like 482913.
  let out = String(text || '').replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  const sub = (re, rep) => { out = out.replace(re, (...m) => { flagged = true; return typeof rep === 'function' ? rep(...m) : rep; }); };
  sub(/\b(?:\d[ -]?){15,16}\b/g, '[card number removed]');
  sub(/\b\d{4}\s?\d{4}\s?\d{4}\b(?=.*(aadhaar|aadhar|आधार))/gi, '[aadhaar removed]');
  // Only a code that directly follows the word ("OTP 482913", "my pin is 1234", "ओटीपी: 5566"), never an amount
  // later in the sentence ("OTP bata diya, 5000 kat gaye").
  out = out.replace(/((?:otp|o\.t\.p|ओटीपी|upi pin|atm pin|pin|पिन|cvv|password|पासवर्ड)(?:\s*(?:is|was|tha|thi|hai|था|है|code|number|no\.?|:|-|=))*\s*)(\d{3,8})(?!\s*(?:rs|rupees?|rupaye|rupay|hazaar|hazar|thousand|lakh|k\b|₹|रुपये|रुपए|हज़ार|हजार|लाख|\d))/gi,
    (_, a) => { flagged = true; return `${a}[removed]`; });
  // Code said after the verb or before the keyword: "OTP bata diya 482913", "482913 wala OTP", "OTP: 48 29 13".
  const AMT = '(?!\\s*(?:rs|rupees?|rupaye|rupay|hazaar|hazar|thousand|lakh|k\\b|₹|रुपये|रुपए|हज़ार|हजार|लाख|kat|gaye|gaya|debit|chale|nikal|कट|गए))';
  out = out.replace(new RegExp(`((?:otp|ओटीपी|upi pin|atm pin|\\bpin\\b|पिन|cvv|password|पासवर्ड|verification code|the code)\\D{0,25}?(?:bata|batay|bataya|bol|share|de|diya|daal|dala|bataya|told|gave|entered|बताया|बता|दिया)\\w*\\s*(?:diya|diye|tha|hai)?\\s*[:\\-]?\\s*)(\\d(?:[\\s-]?\\d){3,7})(?![\\s-]?\\d)${AMT}`, 'gi'), (_, a) => { flagged = true; return `${a}[removed]`; });
  out = out.replace(new RegExp(`(?<![\\d,])(\\d{4,8})(?=\\s*(?:wala|vala|is|tha)?\\s*(?:otp|ओटीपी))`, 'gi'), () => { flagged = true; return '[removed]'; });
  out = out.replace(/((?:otp|ओटीपी)\s*[:\-]?\s*)(\d{2,3}[\s-]\d{2,3}(?:[\s-]\d{1,3})?)(?!\d)/gi, (_, a) => { flagged = true; return `${a}[removed]`; });
  out = out.replace(/((?:aadhaar|aadhar|आधार)\D{0,20})(\d{4}\s?\d{4}\s?\d{4})/gi, (_, a) => { flagged = true; return `${a}[aadhaar removed]`; });
  out = out.replace(/(password|पासवर्ड)(\s*(?:is|hai|tha|:)\s*)(\S+)/gi, (_, a, b) => { flagged = true; return `${a}${b}[removed]`; });
  return { text: out, flagged };
}

export function mergeFacts(oldF = {}, newF = {}) {
  const out = { ...oldF };
  for (const [k, v] of Object.entries(newF || {})) {
    if (v === null || v === undefined || v === '' || (typeof v === 'number' && !isFinite(v))) continue;
    out[k] = v;
  }
  return out;
}

export function missingFacts(facts, stage) {
  if (stage !== 'money_lost') return [];
  const need = ['amount', 'bank_name', 'minutes_ago', 'transaction_id', 'payment_method', 'suspect_phone'];
  return need.filter((k) => facts[k] === undefined || facts[k] === null || facts[k] === '');
}
