// Fallback wording used when no LLM key is set (or the LLM fails). Hindi, Hinglish, English, Tamil, Bengali and Marathi.
// Other detected languages fall back to English (the LLM path answers in every supported language).

const TYPE_LABEL = {
  'hi-IN': { digital_arrest: '"डिजिटल अरेस्ट" (नकली पुलिस/सीबीआई) स्कैम', kyc_otp: 'केवाईसी/ओटीपी स्कैम', fake_customer_care: 'नकली कस्टमर केयर स्कैम', upi_collect_qr: 'यूपीआई क्यूआर/कलेक्ट रिक्वेस्ट स्कैम', investment_task: 'टास्क/निवेश स्कैम', sextortion: 'ब्लैकमेल (सेक्सटॉर्शन) स्कैम', electricity_bill: 'नकली बिजली बिल स्कैम', lottery_prize: 'लॉटरी/इनाम स्कैम', loan_app: 'लोन ऐप उत्पीड़न', remote_access: 'स्क्रीन-शेयर ऐप स्कैम', fake_job: 'नकली नौकरी स्कैम', sim_swap: 'सिम स्वैप', general: 'ऑनलाइन धोखाधड़ी' },
  'hi-en': { digital_arrest: '"digital arrest" (nakli police/CBI) scam', kyc_otp: 'KYC/OTP scam', fake_customer_care: 'nakli customer care scam', upi_collect_qr: 'UPI QR / collect request scam', investment_task: 'task/investment scam', sextortion: 'blackmail (sextortion) scam', electricity_bill: 'nakli bijli bill scam', lottery_prize: 'lottery/inaam scam', loan_app: 'loan app harassment', remote_access: 'screen-share app scam', fake_job: 'nakli naukri scam', sim_swap: 'SIM swap', general: 'online fraud' },
  'ta-IN': { digital_arrest: '"டிஜிட்டல் அரெஸ்ட்" (போலி போலீஸ்/சிபிஐ) மோசடி', kyc_otp: 'கேவைசி/ஓடிபி மோசடி', fake_customer_care: 'போலி கஸ்டமர் கேர் மோசடி', upi_collect_qr: 'யுபிஐ க்யூஆர்/கலெக்ட் கோரிக்கை மோசடி', investment_task: 'டாஸ்க்/முதலீட்டு மோசடி', sextortion: 'மிரட்டல் (செக்ஸ்டார்ஷன்) மோசடி', electricity_bill: 'போலி மின் கட்டண மோசடி', lottery_prize: 'லாட்டரி/பரிசு மோசடி', loan_app: 'சட்டவிரோத கடன் செயலி தொல்லை', remote_access: 'ஸ்கிரீன்-ஷேர் செயலி மோசடி', fake_job: 'போலி வேலை மோசடி', sim_swap: 'சிம் ஸ்வாப்', general: 'ஆன்லைன் மோசடி' },
  'bn-IN': { digital_arrest: '"ডিজিটাল অ্যারেস্ট" (ভুয়া পুলিশ/সিবিআই) প্রতারণা', kyc_otp: 'কেওয়াইসি/ওটিপি প্রতারণা', fake_customer_care: 'ভুয়া কাস্টমার কেয়ার প্রতারণা', upi_collect_qr: 'ইউপিআই কিউআর/কালেক্ট রিকোয়েস্ট প্রতারণা', investment_task: 'টাস্ক/বিনিয়োগ প্রতারণা', sextortion: 'ব্ল্যাকমেল (সেক্সটর্শন) প্রতারণা', electricity_bill: 'ভুয়া বিদ্যুৎ বিল প্রতারণা', lottery_prize: 'লটারি/পুরস্কার প্রতারণা', loan_app: 'বেআইনি লোন অ্যাপের হয়রানি', remote_access: 'স্ক্রিন-শেয়ার অ্যাপ প্রতারণা', fake_job: 'ভুয়া চাকরির প্রতারণা', sim_swap: 'সিম সোয়াপ', general: 'অনলাইন প্রতারণা' },
  'mr-IN': { digital_arrest: '"डिजिटल अरेस्ट" (बनावट पोलीस/सीबीआय) फसवणूक', kyc_otp: 'केवायसी/ओटीपी फसवणूक', fake_customer_care: 'बनावट कस्टमर केअर फसवणूक', upi_collect_qr: 'यूपीआय क्यूआर/कलेक्ट रिक्वेस्ट फसवणूक', investment_task: 'टास्क/गुंतवणूक फसवणूक', sextortion: 'ब्लॅकमेल (सेक्स्टॉर्शन) फसवणूक', electricity_bill: 'बनावट वीज बिल फसवणूक', lottery_prize: 'लॉटरी/बक्षीस फसवणूक', loan_app: 'बेकायदेशीर लोन ॲपचा त्रास', remote_access: 'स्क्रीन-शेअर ॲप फसवणूक', fake_job: 'बनावट नोकरी फसवणूक', sim_swap: 'सिम स्वॅप', general: 'ऑनलाइन फसवणूक' },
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
  'ta-IN': {
    ongoing: (l, da) => `இது ஒரு ${l}. இப்போதே அழைப்பைத் துண்டியுங்கள். பணம் அனுப்ப வேண்டாம், ஓடிபி அல்லது பின் எண்ணை யாரிடமும் சொல்ல வேண்டாம்.${da ? ' போலீஸோ சிபிஐயோ வீடியோ கால் மூலம் யாரையும் கைது செய்வதில்லை.' : ''} ஏற்கனவே பணம் போயிருந்தால் உடனே 1930-க்கு அழைக்கவும்.`,
    lost: (l) => `பயப்பட வேண்டாம், விரைவாகப் புகார் செய்தால் பணம் முடக்கப்பட வாய்ப்பு உண்டு. இது ${l} போலத் தெரிகிறது. முதலில்: இப்போதே 1930-க்கு அழைக்கவும் அல்லது cybercrime.gov.in-ல் புகார் செய்யவும். பிறகு உங்கள் வங்கியை அழைத்து கார்டு மற்றும் யுபிஐ-யை முடக்கச் சொல்லுங்கள்.`,
    noloss: (l) => `இது ${l} போலத் தெரிகிறது. எதையும் அனுப்ப வேண்டாம், எந்த லிங்க் அல்லது க்யூஆர் கோடையும் திறக்க வேண்டாம், அவர்கள் சொல்லும் எந்த செயலியையும் நிறுவ வேண்டாம். அந்த எண்ணை பிளாக் செய்யுங்கள், சஞ்சார் சாத்தியின் Chakshu-வில் புகாரும் செய்யலாம்.`,
    unclear: () => 'இன்னும் கொஞ்சம் சொல்லுங்கள்: யார் தொடர்பு கொண்டார்கள், என்ன கேட்டார்கள், உங்கள் பணம் போய்விட்டதா?',
    safe: () => 'இதில் மோசடிக்கான தெளிவான அறிகுறி தெரியவில்லை. இருந்தாலும் ஓடிபி, பின் அல்லது கடவுச்சொல்லை யாரிடமும் பகிர வேண்டாம்.',
    redacted: 'நீங்கள் ஓடிபி அல்லது பின் சொன்னீர்கள், நான் அதைச் சேமிக்கவில்லை. இந்த எண்களை யாரிடமும் சொல்ல வேண்டாம், என்னிடமும் வேண்டாம்.',
    q: { amount: 'எவ்வளவு பணம் போனது?', bank_name: 'எந்த வங்கி அல்லது யுபிஐ செயலியிலிருந்து பணம் போனது?', minutes_ago: 'இது எவ்வளவு நேரத்துக்கு முன் நடந்தது?', transaction_id: 'வங்கி எஸ்எம்எஸ்-ல் 12 இலக்க பரிவர்த்தனை ஐடி அல்லது UTR தெரிகிறதா?', payment_method: 'பணம் யுபிஐ, கார்டு அல்லது நெட் பேங்கிங் மூலம் போனதா?', suspect_phone: 'அழைப்பு அல்லது செய்தி வந்த எண்ணைச் சொல்லுங்கள்.' },
    plan: { call1930: 'இப்போதே 1930-க்கு அழைக்கவும், அல்லது cybercrime.gov.in-ல் "Report financial fraud" பிரிவில் புகார் செய்யவும்.', bank: 'வங்கியை அழைத்து கார்டு/யுபிஐ/நெட் பேங்கிங்கை முடக்கச் சொல்லி, எழுத்துமூலப் புகார் கொடுங்கள்.', evidence: 'ஸ்கிரீன்ஷாட், வங்கி எஸ்எம்எஸ், பரிவர்த்தனை ஐடி, மோசடிக்காரரின் எண் ஆகியவற்றைப் பத்திரமாக வைத்திருங்கள். எதையும் அழிக்க வேண்டாம்.', hangup: 'அழைப்பைத் துண்டித்து அந்த எண்ணை பிளாக் செய்யுங்கள்.', nopay: 'பணம் அனுப்ப வேண்டாம், ஓடிபி/பின் சொல்ல வேண்டாம்.', chakshu: 'சந்தேகத்துக்குரிய அழைப்பு/செய்தியை சஞ்சார் சாத்தி (Chakshu) தளத்தில் புகார் செய்யுங்கள்.', escalate: 'வங்கி உரிய நேரத்தில் தீர்வு தராவிட்டால் (பொதுவாக 30 நாட்கள், சில வழக்குகளில் அதிகம்), RBI ஒம்புட்ஸ்மேனிடம் (cms.rbi.org.in) புகார் செய்யலாம்.', police: 'மிரட்டல் அல்லது பிளாக்மெயில் இருந்தால் அருகிலுள்ள காவல் நிலையத்திலும் புகார் செய்யுங்கள்.' },
  },
  'bn-IN': {
    ongoing: (l, da) => `এটা একটা ${l}। এখনই ফোন কেটে দিন। টাকা পাঠাবেন না, আর ওটিপি বা পিন কাউকে বলবেন না।${da ? ' পুলিশ বা সিবিআই কখনও ভিডিও কলে কাউকে গ্রেফতার করে না।' : ''} যদি টাকা আগেই চলে গিয়ে থাকে, এখনই 1930-এ ফোন করুন।`,
    lost: (l) => `ঘাবড়াবেন না, তাড়াতাড়ি অভিযোগ করলে টাকা আটকে রাখার সুযোগ থাকে। এটা ${l} বলে মনে হচ্ছে। প্রথমে: এখনই 1930-এ ফোন করুন বা cybercrime.gov.in-এ অভিযোগ জানান। তারপর ব্যাংককে ফোন করে কার্ড আর ইউপিআই ব্লক করান।`,
    noloss: (l) => `এটা ${l} বলে মনে হচ্ছে। কিছু পাঠাবেন না, কোনো লিংক বা কিউআর কোড খুলবেন না, ওরা যে অ্যাপ বলে তা ইনস্টল করবেন না। নম্বরটা ব্লক করুন, আর সঞ্চার সাথীর Chakshu-তে জানাতে পারেন।`,
    unclear: () => 'আমাকে আর একটু বলুন: কে যোগাযোগ করেছে, কী চেয়েছে, আর আপনার টাকা কি চলে গেছে?',
    safe: () => 'এতে প্রতারণার স্পষ্ট লক্ষণ দেখছি না। তবুও ওটিপি, পিন বা পাসওয়ার্ড কখনও কাউকে বলবেন না।',
    redacted: 'আপনি ওটিপি বা পিন বলেছেন, আমি সেটা সেভ করিনি। এই নম্বর কাউকে বলবেন না, আমাকেও না।',
    q: { amount: 'কত টাকা গেছে?', bank_name: 'কোন ব্যাংক বা ইউপিআই অ্যাপ থেকে টাকা গেছে?', minutes_ago: 'এটা কতক্ষণ আগে হয়েছে?', transaction_id: 'ব্যাংকের এসএমএসে ১২ সংখ্যার ট্রানজ্যাকশন আইডি বা UTR দেখা যাচ্ছে?', payment_method: 'টাকা ইউপিআই, কার্ড না নেট ব্যাংকিংয়ে গেছে?', suspect_phone: 'যে নম্বর থেকে ফোন বা মেসেজ এসেছিল সেটা বলুন।' },
    plan: { call1930: 'এখনই 1930-এ ফোন করুন, অথবা cybercrime.gov.in-এ "Report financial fraud"-এ অভিযোগ করুন।', bank: 'ব্যাংকে ফোন করে কার্ড/ইউপিআই/নেট ব্যাংকিং ব্লক করান এবং লিখিত অভিযোগ দিন।', evidence: 'স্ক্রিনশট, ব্যাংকের এসএমএস, ট্রানজ্যাকশন আইডি আর প্রতারকের নম্বর যত্ন করে রাখুন। কিছু মুছবেন না।', hangup: 'ফোন কেটে দিন আর ওই নম্বর ব্লক করুন।', nopay: 'কোনো টাকা পাঠাবেন না, ওটিপি/পিন বলবেন না।', chakshu: 'সঞ্চার সাথী পোর্টালের Chakshu-তে সন্দেহজনক কল/মেসেজ জানান।', escalate: 'ব্যাংক নির্দিষ্ট সময়ে সমাধান না করলে (সাধারণত ৩০ দিন, কিছু ক্ষেত্রে বেশি), আরবিআই ওম্বুডসম্যানের (cms.rbi.org.in) কাছে অভিযোগ করতে পারেন।', police: 'হুমকি বা ব্ল্যাকমেল হলে কাছের থানায়ও অভিযোগ করুন।' },
  },
  'mr-IN': {
    ongoing: (l, da) => `ही ${l} आहे. आत्ताच कॉल कट करा. पैसे पाठवू नका, आणि ओटीपी किंवा पिन कोणालाही सांगू नका.${da ? ' पोलीस किंवा सीबीआय कधीही व्हिडिओ कॉलवर कोणाला अटक करत नाहीत.' : ''} जर पैसे आधीच गेले असतील, तर लगेच 1930 वर कॉल करा.`,
    lost: (l) => `घाबरू नका, लवकर तक्रार केल्यास पैसे रोखले जाण्याची शक्यता असते. ही ${l} वाटते. आधी: आत्ताच 1930 वर कॉल करा किंवा cybercrime.gov.in वर तक्रार करा. मग बँकेला कॉल करून कार्ड आणि यूपीआय ब्लॉक करा.`,
    noloss: (l) => `ही ${l} वाटते. काहीही पाठवू नका, कोणतीही लिंक किंवा क्यूआर कोड उघडू नका, ते सांगतील ते ॲप इन्स्टॉल करू नका. तो नंबर ब्लॉक करा, आणि संचार साथीच्या Chakshu वर तक्रार करू शकता.`,
    unclear: () => 'मला थोडं अजून सांगा: कोणी संपर्क केला, त्यांनी काय मागितलं, आणि तुमचे पैसे गेले आहेत का?',
    safe: () => 'यात फसवणुकीची स्पष्ट चिन्हं दिसत नाहीत. तरीही ओटीपी, पिन किंवा पासवर्ड कधीही कोणाला सांगू नका.',
    redacted: 'तुम्ही ओटीपी किंवा पिन सांगितला, मी तो सेव्ह केला नाही. हे नंबर कोणालाही सांगू नका, मलाही नाही.',
    q: { amount: 'किती पैसे गेले?', bank_name: 'कोणत्या बँकेतून किंवा यूपीआय ॲपवरून पैसे गेले?', minutes_ago: 'हे किती वेळापूर्वी झालं?', transaction_id: 'बँकेच्या एसएमएसमध्ये १२ अंकी ट्रान्झॅक्शन आयडी किंवा UTR दिसतो का?', payment_method: 'पैसे यूपीआयने, कार्डने की नेट बँकिंगने गेले?', suspect_phone: 'ज्या नंबरवरून कॉल किंवा मेसेज आला तो नंबर सांगा.' },
    plan: { call1930: 'आत्ताच 1930 वर कॉल करा, किंवा cybercrime.gov.in वर "Report financial fraud" मध्ये तक्रार करा.', bank: 'बँकेला कॉल करून कार्ड/यूपीआय/नेट बँकिंग ब्लॉक करा आणि लेखी तक्रार द्या.', evidence: 'स्क्रीनशॉट, बँकेचे एसएमएस, ट्रान्झॅक्शन आयडी आणि ठगाचा नंबर जपून ठेवा. काहीही डिलीट करू नका.', hangup: 'कॉल कट करा आणि तो नंबर ब्लॉक करा.', nopay: 'कोणतेही पैसे पाठवू नका, ओटीपी/पिन सांगू नका.', chakshu: 'संचार साथी पोर्टलच्या Chakshu वर संशयास्पद कॉल/मेसेज कळवा.', escalate: 'बँकेने ठरलेल्या वेळेत निराकरण न केल्यास (साधारणपणे ३० दिवस, काही प्रकरणांत जास्त), RBI लोकपालाकडे (cms.rbi.org.in) तक्रार करू शकता.', police: 'धमकी किंवा ब्लॅकमेल होत असेल तर जवळच्या पोलीस ठाण्यातही तक्रार करा.' },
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
  'ta-IN': { more: 'சரி, குறித்துக்கொண்டேன்.', done: 'சரி, தேவையான தகவல் எல்லாம் கிடைத்தது. உங்கள் புகார் மற்றும் வங்கிக்கான கடிதத்தின் வரைவு தயார். அதை cybercrime.gov.in-ல் அல்லது வங்கியில் கொடுங்கள். 1930-க்கு கண்டிப்பாக அழைக்கவும்.' },
  'bn-IN': { more: 'ঠিক আছে, লিখে নিলাম।', done: 'ঠিক আছে, সব তথ্য পেয়েছি। আপনার অভিযোগ আর ব্যাংকের চিঠির খসড়া তৈরি, সেটা cybercrime.gov.in-এ বা ব্যাংকে দিন। 1930-এ অবশ্যই ফোন করুন।' },
  'mr-IN': { more: 'ठीक आहे, नोंद करून घेतली.', done: 'ठीक आहे, सर्व माहिती मिळाली. तुमची तक्रार आणि बँकेला पत्राचा मसुदा तयार आहे, तो cybercrime.gov.in वर किंवा बँकेत द्या. 1930 वर कॉल नक्की करा.' },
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
