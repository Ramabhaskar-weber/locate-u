import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AppLang = 'en' | 'hi' | 'te' | 'ta' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu' | 'pa';

export const APP_LANGUAGES: { code: AppLang; label: string; short: string }[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'hi', label: 'हिन्दी (Hindi)', short: 'हिं' },
  { code: 'te', label: 'తెలుగు (Telugu)', short: 'తె' },
  { code: 'ta', label: 'தமிழ் (Tamil)', short: 'த' },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)', short: 'ಕ' },
  { code: 'ml', label: 'മലയാളം (Malayalam)', short: 'മ' },
  { code: 'bn', label: 'বাংলা (Bengali)', short: 'বা' },
  { code: 'mr', label: 'मराठी (Marathi)', short: 'म' },
  { code: 'gu', label: 'ગુજરાતી (Gujarati)', short: 'ગુ' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ (Punjabi)', short: 'ਪੰ' },
];

type Dict = Record<string, string>;

const DICT: Record<AppLang, Dict> = {
  en: {
    home: 'Home', map: 'Map', temples: 'Temples of India', templesShort: 'Temples',
    transport: 'Transport Hub', rides: 'Rides', language: 'Language Assistant',
    discover: 'Weather & Discovery', explore: 'Travel Guide & AI', guide: 'Guide',
    wallet: 'Wallet & Trips', india: 'India Explorer', saved: 'Saved Places',
    settings: 'Settings & Profile', support: 'Help & Support', about: 'Data & About',
    more: 'More', search: 'Search...', sos: 'SOS 112', appLanguage: 'App Language',
  },
  hi: {
    home: 'होम', map: 'मैप', temples: 'भारत के मंदिर', templesShort: 'मंदिर',
    transport: 'ट्रांसपोर्ट हब', rides: 'राइड्स', language: 'भाषा सहायक',
    discover: 'मौसम और खोज', explore: 'यात्रा गाइड और AI', guide: 'गाइड',
    wallet: 'वॉलेट और यात्रा', india: 'भारत एक्सप्लोरर', saved: 'सहेजे गए स्थान',
    settings: 'सेटिंग्स और प्रोफ़ाइल', support: 'सहायता', about: 'डेटा और परिचय',
    more: 'अधिक', search: 'खोजें...', sos: 'SOS 112', appLanguage: 'ऐप की भाषा',
  },
  te: {
    home: 'హోమ్', map: 'మ్యాప్', temples: 'భారత దేవాలయాలు', templesShort: 'గుడులు',
    transport: 'ట్రాన్స్‌పోర్ట్ హబ్', rides: 'రైడ్స్', language: 'భాషా సహాయకుడు',
    discover: 'వాతావరణం & అన్వేషణ', explore: 'ట్రావెల్ గైడ్ & AI', guide: 'గైడ్',
    wallet: 'వాలెట్ & ట్రిప్స్', india: 'భారత ఎక్స్‌ప్లోరర్', saved: 'సేవ్ చేసినవి',
    settings: 'సెట్టింగ్స్ & ప్రొఫైల్', support: 'సహాయం', about: 'సమాచారం',
    more: 'మరిన్ని', search: 'వెతకండి...', sos: 'SOS 112', appLanguage: 'యాప్ భాష',
  },
  ta: {
    home: 'முகப்பு', map: 'வரைபடம்', temples: 'இந்தியக் கோவில்கள்', templesShort: 'கோவில்',
    transport: 'போக்குவரத்து', rides: 'பயணம்', language: 'மொழி உதவி',
    discover: 'வானிலை & தேடல்', explore: 'பயண வழிகாட்டி & AI', guide: 'வழிகாட்டி',
    wallet: 'வாலட் & பயணங்கள்', india: 'இந்தியா உலா', saved: 'சேமித்தவை',
    settings: 'அமைப்புகள்', support: 'உதவி', about: 'தகவல்',
    more: 'மேலும்', search: 'தேடு...', sos: 'SOS 112', appLanguage: 'மொழி',
  },
  kn: {
    home: 'ಮುಖಪುಟ', map: 'ನಕ್ಷೆ', temples: 'ಭಾರತದ ದೇವಾಲಯಗಳು', templesShort: 'ದೇಗುಲ',
    transport: 'ಸಾರಿಗೆ ಕೇಂದ್ರ', rides: 'ರೈಡ್ಸ್', language: 'ಭಾಷಾ ಸಹಾಯಕ',
    discover: 'ಹವಾಮಾನ & ಅನ್ವೇಷಣೆ', explore: 'ಪ್ರವಾಸ ಮಾರ್ಗದರ್ಶಿ', guide: 'ಗೈಡ್',
    wallet: 'ವಾಲೆಟ್ & ಪ್ರವಾಸ', india: 'ಭಾರತ ಅನ್ವೇಷಣೆ', saved: 'ಉಳಿಸಿದ ಸ್ಥಳಗಳು',
    settings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು', support: 'ಸಹಾಯ', about: 'ಮಾಹಿತಿ',
    more: 'ಇನ್ನಷ್ಟು', search: 'ಹುಡುಕಿ...', sos: 'SOS 112', appLanguage: 'ಅಪ್ಲಿಕೇಶನ್ ಭಾಷೆ',
  },
  ml: {
    home: 'ഹോം', map: 'മാപ്പ്', temples: 'ഇന്ത്യൻ ക്ഷേത്രങ്ങൾ', templesShort: 'ക്ഷേത്രം',
    transport: 'ട്രാൻസ്പോർട്ട് ഹബ്', rides: 'യാത്ര', language: 'ഭാഷാ സഹായി',
    discover: 'കാലാവസ്ഥ & തിരയൽ', explore: 'ട്രാവൽ ഗൈഡ് & AI', guide: 'ഗൈഡ്',
    wallet: 'വാലറ്റ് & യാത്രകൾ', india: 'ഇന്ത്യ എക്സ്പ്ലോറർ', saved: 'സേവ് ചെയ്തവ',
    settings: 'സെറ്റിംഗുകൾ', support: 'സഹായം', about: 'വിവരങ്ങൾ',
    more: 'കൂടുതൽ', search: 'തിരയുക...', sos: 'SOS 112', appLanguage: 'ഭാഷ',
  },
  bn: {
    home: 'হোম', map: 'ম্যাপ', temples: 'ভারতের মন্দির', templesShort: 'মন্দির',
    transport: 'পরিবহন হাব', rides: 'রাইড', language: 'ভাষা সহায়ক',
    discover: 'আবহাওয়া ও অন্বেষণ', explore: 'ভ্রমণ গাইড ও AI', guide: 'গাইড',
    wallet: 'ওয়ালেট ও ভ্রমণ', india: 'ভারত এক্সপ্লোরার', saved: 'সংরক্ষিত স্থান',
    settings: 'সেটিংস ও প্রোফাইল', support: 'সহায়তা', about: 'তথ্য',
    more: 'আরও', search: 'খুঁজুন...', sos: 'SOS 112', appLanguage: 'অ্যাপের ভাষা',
  },
  mr: {
    home: 'होम', map: 'नकाशा', temples: 'भारतातील मंदिरे', templesShort: 'मंदिरे',
    transport: 'वाहतूक हब', rides: 'राइड्स', language: 'भाषा सहाय्यक',
    discover: 'हवामान व शोध', explore: 'प्रवास मार्गदर्शक', guide: 'गाईड',
    wallet: 'वॉलेट व सहली', india: 'भारत एक्सप्लोरर', saved: 'जतन केलेली ठिकाणे',
    settings: 'सेटिंग्ज व प्रोफाइल', support: 'मदत', about: 'माहिती',
    more: 'अधिक', search: 'शोधा...', sos: 'SOS 112', appLanguage: 'अॅप भाषा',
  },
  gu: {
    home: 'હોમ', map: 'નકશો', temples: 'ભારતના મંદિરો', templesShort: 'મંદિરો',
    transport: 'ટ્રાન્સપોર્ટ હબ', rides: 'રાઇડ્સ', language: 'ભાષા સહાયક',
    discover: 'હવામાન અને શોધ', explore: 'ટ્રાવેલ ગાઇડ', guide: 'ગાઇડ',
    wallet: 'વોલેટ અને ટ્રિપ્સ', india: 'ભારત એક્સપ્લોરર', saved: 'સાચવેલા સ્થળો',
    settings: 'સેટિંગ્સ', support: 'મદદ', about: 'માહિતી',
    more: 'વધુ', search: 'શોધો...', sos: 'SOS 112', appLanguage: 'એપની ભાષા',
  },
  pa: {
    home: 'ਹੋਮ', map: 'ਨਕਸ਼ਾ', temples: 'ਭਾਰਤ ਦੇ ਮੰਦਰ', templesShort: 'ਮੰਦਰ',
    transport: 'ਟ੍ਰਾਂਸਪੋਰਟ ਹੱਬ', rides: 'ਰਾਈਡਜ਼', language: 'ਭਾਸ਼ਾ ਸਹਾਇਕ',
    discover: 'ਮੌਸਮ ਤੇ ਖੋਜ', explore: 'ਟ੍ਰੈਵਲ ਗਾਈਡ', guide: 'ਗਾਈਡ',
    wallet: 'ਵਾਲਿਟ ਤੇ ਯਾਤਰਾ', india: 'ਭਾਰਤ ਐਕਸਪਲੋਰਰ', saved: 'ਸੰਭਾਲੀਆਂ ਥਾਵਾਂ',
    settings: 'ਸੈਟਿੰਗਾਂ', support: 'ਮਦਦ', about: 'ਜਾਣਕਾਰੀ',
    more: 'ਹੋਰ', search: 'ਖੋਜੋ...', sos: 'SOS 112', appLanguage: 'ਐਪ ਦੀ ਭਾਸ਼ਾ',
  },
};

interface I18nState {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
}

export const useI18nStore = create<I18nState>()(
  persist(
    (set) => ({
      lang: 'en',
      setLang: (lang) => set({ lang }),
    }),
    { name: 'locate-u-lang' },
  ),
);

export function useI18n() {
  const lang = useI18nStore((s) => s.lang);
  const setLang = useI18nStore((s) => s.setLang);
  const t = (key: string, fallback?: string) => DICT[lang]?.[key] || DICT.en[key] || fallback || key;
  return { lang, setLang, t };
}
