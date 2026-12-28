// What stands on the few buttons a barber uses. The barber's own language is
// large, and the customer's is small beneath it.
const words = {
  listen: {
    en: 'Listen',
    hi: 'सुनिए',
    kn: 'ಕೇಳಿ',
    ta: 'கேளுங்கள்',
    gu: 'સાંભળો',
    pa: 'ਸੁਣੋ',
    or: 'ଶୁଣନ୍ତୁ',
  },
  stop: {
    en: 'Stop',
    hi: 'रोकिए',
    kn: 'ನಿಲ್ಲಿಸಿ',
    ta: 'நிறுத்துங்கள்',
    gu: 'રોકો',
    pa: 'ਰੋਕੋ',
    or: 'ବନ୍ଦ କରନ୍ତୁ',
  },
  talk: {
    en: 'Talk',
    hi: 'बात करें',
    kn: 'ಮಾತಾಡಿ',
    ta: 'பேசுங்கள்',
    gu: 'વાત કરો',
    pa: 'ਗੱਲ ਕਰੋ',
    or: 'କଥା ହୁଅନ୍ତୁ',
  },
  ok: { en: 'OK', hi: 'ठीक है', kn: 'ಸರಿ', ta: 'சரி', gu: 'ઠીક છે', pa: 'ਠੀਕ ਹੈ', or: 'ଠିକ ଅଛି' },
  barber: {
    en: 'I can do this cut',
    hi: 'यह कटिंग हो जाएगी',
    kn: 'ಈ ಕಟಿಂಗ್ ಮಾಡಬಹುದು',
    ta: 'இந்த கட்டிங் செய்யலாம்',
    gu: 'આ કટિંગ થઈ જશે',
    pa: 'ਇਹ ਕਟਿੰਗ ਹੋ ਜਾਵੇਗੀ',
    or: 'ଏହି କଟିଂ ହୋଇଯିବ',
  },
  customer: {
    en: 'This is the cut I want',
    hi: 'मुझे यही कटिंग चाहिए',
    kn: 'ನನಗೆ ಇದೇ ಕಟಿಂಗ್ ಬೇಕು',
    ta: 'எனக்கு இதே கட்டிங் வேண்டும்',
    gu: 'મને આ જ કટિંગ જોઈએ છે',
    pa: 'ਮੈਨੂੰ ਇਹੀ ਕਟਿੰਗ ਚਾਹੀਦੀ ਹੈ',
    or: 'ମୋର ଏହି କଟିଂ ଦରକାର',
  },
}

export const chairWords = Object.keys(words)

/** The word in a language, or in English where the app has none. */
export function chairWord(name, language) {
  const word = words[name][language.split('-')[0]]
  return word ? { text: word, lang: language } : { text: words[name].en, lang: 'en-IN' }
}
