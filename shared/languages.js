// India's 22 scheduled languages (8th Schedule), plus English and Hinglish (code-mixed).
// `bcp47` is what speech/translation providers expect. `script` drives font choice and direction.
// `sample` holds the three demo caption lines used by the prototype and the mock provider.
// review: true means the sample text needs a native speaker's check before launch.
export const LANGUAGES = [
  { code: 'hi', bcp47: 'hi-IN', name: 'Hindi', native: 'हिंदी', script: 'Deva', sample: ['नमस्ते दोस्तों!', 'आज हम घर पर चाय बना रहे हैं', 'आख़िर तक ज़रूर देखना!'] },
  { code: 'hinglish', bcp47: 'hi-IN', name: 'Hinglish', native: 'Hinglish', script: 'Latn', sample: ['Hello dosto!', 'Aaj ghar pe chai bana rahe hain', 'End tak zaroor dekhna!'] },
  { code: 'en', bcp47: 'en-IN', name: 'English', native: 'English', script: 'Latn', sample: ['Hello friends!', "Today we're making chai at home", 'Watch till the end!'] },
  { code: 'bn', bcp47: 'bn-IN', name: 'Bengali', native: 'বাংলা', script: 'Beng', sample: ['নমস্কার বন্ধুরা!', 'আজ আমরা বাড়িতে চা বানাচ্ছি', 'শেষ পর্যন্ত অবশ্যই দেখো!'] },
  { code: 'mr', bcp47: 'mr-IN', name: 'Marathi', native: 'मराठी', script: 'Deva', sample: ['नमस्कार मित्रांनो!', 'आज आपण घरी चहा बनवत आहोत', 'शेवटपर्यंत नक्की पहा!'] },
  { code: 'te', bcp47: 'te-IN', name: 'Telugu', native: 'తెలుగు', script: 'Telu', sample: ['నమస్కారం మిత్రులారా!', 'ఈరోజు మనం ఇంట్లో టీ చేస్తున్నాం', 'చివరి వరకు తప్పకుండా చూడండి!'] },
  { code: 'ta', bcp47: 'ta-IN', name: 'Tamil', native: 'தமிழ்', script: 'Taml', sample: ['வணக்கம் நண்பர்களே!', 'இன்று நாம் வீட்டில் டீ போடுகிறோம்', 'கடைசி வரை பாருங்கள்!'] },
  { code: 'gu', bcp47: 'gu-IN', name: 'Gujarati', native: 'ગુજરાતી', script: 'Gujr', sample: ['નમસ્તે મિત્રો!', 'આજે આપણે ઘરે ચા બનાવીએ છીએ', 'છેલ્લે સુધી જરૂર જોજો!'] },
  { code: 'ur', bcp47: 'ur-IN', name: 'Urdu', native: 'اردو', script: 'Arab', rtl: true, sample: ['آداب دوستو!', 'آج ہم گھر پر چائے بنا رہے ہیں', 'آخر تک ضرور دیکھنا!'] },
  { code: 'kn', bcp47: 'kn-IN', name: 'Kannada', native: 'ಕನ್ನಡ', script: 'Knda', sample: ['ನಮಸ್ಕಾರ ಸ್ನೇಹಿತರೇ!', 'ಇಂದು ನಾವು ಮನೆಯಲ್ಲಿ ಟೀ ಮಾಡುತ್ತಿದ್ದೇವೆ', 'ಕೊನೆಯವರೆಗೂ ನೋಡಿ!'] },
  { code: 'or', bcp47: 'od-IN', name: 'Odia', native: 'ଓଡ଼ିଆ', script: 'Orya', sample: ['ନମସ୍କାର ବନ୍ଧୁମାନେ!', 'ଆଜି ଆମେ ଘରେ ଚା ତିଆରି କରୁଛୁ', 'ଶେଷ ପର୍ଯ୍ୟନ୍ତ ନିଶ୍ଚୟ ଦେଖନ୍ତୁ!'] },
  { code: 'ml', bcp47: 'ml-IN', name: 'Malayalam', native: 'മലയാളം', script: 'Mlym', sample: ['നമസ്കാരം സുഹൃത്തുക്കളേ!', 'ഇന്ന് നമ്മൾ വീട്ടിൽ ചായ ഉണ്ടാക്കുന്നു', 'അവസാനം വരെ കാണണേ!'] },
  { code: 'pa', bcp47: 'pa-IN', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', script: 'Guru', sample: ['ਸਤ ਸ੍ਰੀ ਅਕਾਲ ਦੋਸਤੋ!', 'ਅੱਜ ਅਸੀਂ ਘਰ ਵਿੱਚ ਚਾਹ ਬਣਾ ਰਹੇ ਹਾਂ', 'ਅਖੀਰ ਤੱਕ ਜ਼ਰੂਰ ਦੇਖਣਾ!'] },
  { code: 'as', bcp47: 'as-IN', name: 'Assamese', native: 'অসমীয়া', script: 'Beng', sample: ['নমস্কাৰ বন্ধুসকল!', 'আজি আমি ঘৰতে চাহ বনাইছোঁ', 'শেষলৈকে চাব!'] },
  { code: 'mai', bcp47: 'mai-IN', name: 'Maithili', native: 'मैथिली', script: 'Deva', review: true, sample: ['प्रणाम मित्र सभ!', 'आइ हम सभ घरमे चाह बना रहल छी', 'अंत धरि जरूर देखू!'] },
  { code: 'sat', bcp47: 'sat-IN', name: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ', script: 'Olck', review: true, sample: ['ᱡᱚᱦᱟᱨ ᱜᱟᱛᱮ ᱠᱚ!', 'ᱛᱮᱦᱮᱧ ᱟᱵᱚ ᱚᱲᱟᱜ ᱨᱮ ᱪᱟ ᱵᱮᱱᱟᱣ ᱮᱫᱟ', 'ᱢᱩᱪᱟᱹᱫ ᱦᱟᱹᱵᱤᱡ ᱧᱮᱞ ᱢᱮ!'] },
  { code: 'ks', bcp47: 'ks-IN', name: 'Kashmiri', native: 'كٲشُر', script: 'Arab', rtl: true, review: true, sample: ['آداب دوستو!', 'اَز چھِ اَسۍ گرِ چاے بناوان', 'آخرس تام ضرور وُچھِو!'] },
  { code: 'ne', bcp47: 'ne-IN', name: 'Nepali', native: 'नेपाली', script: 'Deva', sample: ['नमस्ते साथीहरू!', 'आज हामी घरमा चिया बनाउँदैछौं', 'अन्त्यसम्म अवश्य हेर्नुहोस्!'] },
  { code: 'sd', bcp47: 'sd-IN', name: 'Sindhi', native: 'سنڌي', script: 'Arab', rtl: true, review: true, sample: ['سلام دوستو!', 'اڄ اسين گهر ۾ چانهه ٺاهي رهيا آهيون', 'آخر تائين ضرور ڏسجو!'] },
  { code: 'kok', bcp47: 'kok-IN', name: 'Konkani', native: 'कोंकणी', script: 'Deva', review: true, sample: ['नमस्कार इश्टांनो!', 'आयज आमी घरा चा करतात', 'शेवटमेरेन पळयात!'] },
  { code: 'doi', bcp47: 'doi-IN', name: 'Dogri', native: 'डोगरी', script: 'Deva', review: true, sample: ['नमस्ते दोस्तो!', 'अज्ज अस घरै च चाह बना करदे आं', 'अखीर तगर जरूर दिक्खेओ!'] },
  { code: 'mni', bcp47: 'mni-IN', name: 'Manipuri', native: 'ꯃꯩꯇꯩꯂꯣꯟ', script: 'Mtei', review: true, sample: ['ꯈꯨꯔꯨꯃꯖꯔꯤ ꯃꯔꯨꯞꯁꯤꯡ!', 'ꯉꯁꯤ ꯑꯩꯈꯣꯌꯅ ꯌꯨꯃꯗ ꯆꯥ ꯁꯦꯝꯂꯤ', 'ꯑꯔꯣꯏꯕ ꯐꯥꯑꯣꯕ ꯌꯦꯡꯕꯤꯌꯨ!'] },
  { code: 'brx', bcp47: 'brx-IN', name: 'Bodo', native: 'बड़ो', script: 'Deva', review: true, sample: ['खुलुमबाय लोगोफोर!', 'दिनै जों न आव साह दानायदों', 'जोबनाय सिम नायनो!'] },
  { code: 'sa', bcp47: 'sa-IN', name: 'Sanskrit', native: 'संस्कृतम्', script: 'Deva', review: true, sample: ['नमः मित्राणि!', 'अद्य वयं गृहे चायं पचामः', 'अन्तपर्यन्तं अवश्यं पश्यन्तु!'] },
];

export const SCHEDULED_COUNT = LANGUAGES.filter((l) => l.code !== 'en' && l.code !== 'hinglish').length; // 22

// One display font family per script; Baloo keeps one brand voice across scripts.
export const SCRIPT_FONTS = {
  Latn: 'Baloo 2', Deva: 'Baloo 2', Beng: 'Baloo Da 2', Telu: 'Baloo Tammudu 2', Taml: 'Baloo Thambi 2',
  Gujr: 'Baloo Bhai 2', Knda: 'Baloo Tamma 2', Orya: 'Baloo Bhaina 2', Mlym: 'Baloo Chettan 2', Guru: 'Baloo Paaji 2',
  Arab: 'Noto Naskh Arabic', Olck: 'Noto Sans Ol Chiki', Mtei: 'Noto Sans Meetei Mayek',
};

export const byCode = (code) => LANGUAGES.find((l) => l.code === code);
export const fontFor = (code) => `'${SCRIPT_FONTS[byCode(code)?.script] || 'Baloo 2'}', 'Baloo 2', system-ui, sans-serif`;

// Filler words removed by Smart Cut, across common languages (lower-cased).
export const FILLERS = ['umm', 'um', 'uh', 'hmm', 'matlab', 'basically', 'like', 'actually', 'वो', 'मतलब', 'अच्छा', 'ennaa', 'adhu', 'ante', 'mane'];
