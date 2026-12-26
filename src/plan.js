// The order of the lines is shared with the five regions on the cut card.
// Personal notes are never interpolated into the translated instructions.
const copy = {
  en: {
    top: {
      keep: 'Keep the full length on top.',
      trim: 'Just trim the ends on top.',
      short: 'Cut the top short. Show me how much first.',
    },
    sides: {
      natural: 'Keep the sides natural, without a fade.',
      low: 'Keep the taper low, just above the ears.',
      mid: 'Start the fade midway up the sides.',
      high: 'Start the fade high on the sides.',
    },
    skin: {
      true: 'A skin fade is okay. Confirm the shortest length first.',
      false: 'No zero guard or razor. Keep the scalp covered.',
    },
    fringe: {
      keep: 'Leave the front at its current length.',
      trim: 'Lightly trim the ends at the front.',
      off: 'Style the front off the forehead. Confirm the length before cutting.',
    },
    neck: {
      natural: 'Follow the natural hairline at the neck.',
      round: 'Round off the neckline.',
      square: 'Keep the neckline straight with square corners.',
    },
    checks: [
      'Are the sides short enough, or should I go shorter?',
      'Before I trim the front, can you show me where it should end?',
      'Can you check the neckline and the finished cut in the mirror?',
    ],
  },
  hi: {
    top: {
      keep: 'ऊपर के बालों की लंबाई इतनी ही रखिए।',
      trim: 'ऊपर के बालों के सिर्फ़ सिरे ट्रिम कीजिए।',
      short: 'ऊपर के बाल छोटे कीजिए। पहले दिखाइए कितना काटेंगे।',
    },
    sides: {
      natural: 'दोनों तरफ़ बाल नैचुरल रखिए, फ़ेड मत कीजिए।',
      low: 'टेपर नीचे रखिए, कानों के ठीक ऊपर।',
      mid: 'दोनों तरफ़ बीच की ऊँचाई से फ़ेड शुरू कीजिए।',
      high: 'दोनों तरफ़ फ़ेड ऊपर से शुरू कीजिए।',
    },
    skin: {
      true: 'स्किन फ़ेड ठीक है। सबसे छोटी लंबाई पहले तय कर लें।',
      false: 'ज़ीरो या उस्तरा मत लगाइए। सिर की त्वचा नहीं दिखनी चाहिए।',
    },
    fringe: {
      keep: 'आगे के बालों की लंबाई मत घटाइए।',
      trim: 'आगे के बालों के सिरे हल्के से ट्रिम कीजिए।',
      off: 'बाल ऐसे सेट कीजिए कि माथा खुला रहे। काटने से पहले लंबाई तय कर लें।',
    },
    neck: {
      natural: 'गर्दन पर बालों की नैचुरल लाइन रखिए।',
      round: 'गर्दन पर बालों की लाइन गोल रखिए।',
      square: 'गर्दन पर सीधी लाइन और चौकोर कोने रखिए।',
    },
    checks: [
      'दोनों तरफ़ इतनी लंबाई ठीक है या और छोटा करूँ?',
      'आगे के बाल काटने से पहले दिखा देंगे कि कितने लंबे रखने हैं?',
      'शीशे में गर्दन की लाइन और पूरा कट देख लेंगे?',
    ],
  },
  kn: {
    top: {
      keep: 'ಮೇಲಿನ ಕೂದಲಿನ ಉದ್ದ ಹಾಗೇ ಇರಲಿ.',
      trim: 'ಮೇಲಿನ ಕೂದಲಿನ ತುದಿಗಳನ್ನು ಮಾತ್ರ ಟ್ರಿಮ್ ಮಾಡಿ.',
      short: 'ಮೇಲಿನ ಕೂದಲು ಚಿಕ್ಕದಾಗಿರಲಿ. ಎಷ್ಟು ಕತ್ತರಿಸುತ್ತೀರಿ ಅಂತ ಮೊದಲು ತೋರಿಸಿ.',
    },
    sides: {
      natural: 'ಎರಡೂ ಬದಿಯ ಕೂದಲು ಸಹಜವಾಗಿರಲಿ. ಫೇಡ್ ಬೇಡ.',
      low: 'ಟೇಪರ್ ಕೆಳಗೇ ಇರಲಿ, ಕಿವಿಗಳ ಸ್ವಲ್ಪ ಮೇಲೆ.',
      mid: 'ಎರಡೂ ಬದಿಗಳಲ್ಲಿ ಮಧ್ಯದಿಂದ ಫೇಡ್ ಶುರು ಮಾಡಿ.',
      high: 'ಎರಡೂ ಬದಿಗಳಲ್ಲಿ ಮೇಲಿನಿಂದ ಫೇಡ್ ಶುರು ಮಾಡಿ.',
    },
    skin: {
      true: 'ಸ್ಕಿನ್ ಫೇಡ್ ಮಾಡಬಹುದು. ಎಷ್ಟು ಚಿಕ್ಕದಾಗಬೇಕು ಅಂತ ಮೊದಲು ಮಾತಾಡೋಣ.',
      false: 'ಜೀರೋ ಅಥವಾ ರೇಜರ್ ಬೇಡ. ತಲೆಯ ಚರ್ಮ ಕಾಣಬಾರದು.',
    },
    fringe: {
      keep: 'ಮುಂದಿನ ಕೂದಲಿನ ಉದ್ದ ಹಾಗೇ ಇರಲಿ.',
      trim: 'ಮುಂದಿನ ಕೂದಲಿನ ತುದಿಗಳನ್ನು ಸ್ವಲ್ಪ ಟ್ರಿಮ್ ಮಾಡಿ.',
      off: 'ಹಣೆಯ ಮೇಲೆ ಕೂದಲು ಬೀಳದಂತೆ ಸೆಟ್ ಮಾಡಿ. ಕತ್ತರಿಸುವ ಮೊದಲು ಉದ್ದವನ್ನು ಖಚಿತಪಡಿಸಿ.',
    },
    neck: {
      natural: 'ಕತ್ತಿನ ಹತ್ತಿರ ಕೂದಲಿನ ಗೆರೆ ಸಹಜವಾಗಿರಲಿ.',
      round: 'ಕತ್ತಿನ ಹತ್ತಿರ ಕೂದಲಿನ ಗೆರೆಯನ್ನು ದುಂಡಗೆ ಮಾಡಿ.',
      square: 'ಕತ್ತಿನ ಹತ್ತಿರ ನೇರ ಗೆರೆ ಇರಲಿ. ಮೂಲೆಗಳನ್ನು ಚೌಕವಾಗಿ ಮಾಡಿ.',
    },
    checks: [
      'ಎರಡೂ ಬದಿಗಳಲ್ಲಿ ಇಷ್ಟು ಸಾಕಾ ಅಥವಾ ಇನ್ನೂ ಚಿಕ್ಕದಾಗಿ ಕತ್ತರಿಸಬೇಕಾ?',
      'ಮುಂದಿನ ಕೂದಲು ಕತ್ತರಿಸೋ ಮೊದಲು ಎಷ್ಟು ಉದ್ದ ಇರಬೇಕು ಅಂತ ತೋರಿಸ್ತೀರಾ?',
      'ಕನ್ನಡಿಯಲ್ಲಿ ಕತ್ತಿನ ಗೆರೆ ಮತ್ತು ಒಟ್ಟು ಹೇರ್‌ಕಟ್ ಒಮ್ಮೆ ನೋಡ್ತೀರಾ?',
    ],
  },
  ta: {
    top: {
      keep: 'மேலே உள்ள முடியின் நீளத்தைக் குறைக்க வேண்டாம்.',
      trim: 'மேலே முடியின் நுனியை மட்டும் டிரிம் செய்யுங்கள்.',
      short: 'மேலே குட்டையாக வெட்டுங்கள். எவ்வளவு வெட்டுவீர்கள் என்று முதலில் காட்டுங்கள்.',
    },
    sides: {
      natural: 'இரண்டு பக்கமும் இயல்பாக இருக்கட்டும். ஃபேட் வேண்டாம்.',
      low: 'காதுகளுக்குச் சற்று மேலே லோ டேப்பர் செய்யுங்கள்.',
      mid: 'இரண்டு பக்கமும் நடுவிலிருந்து ஃபேட் செய்யுங்கள்.',
      high: 'இரண்டு பக்கமும் மேலிருந்து ஃபேட் செய்யுங்கள்.',
    },
    skin: {
      true: 'ஸ்கின் ஃபேட் செய்யலாம். எவ்வளவு குறைக்கலாம் என்று முதலில் பேசுவோம்.',
      false: 'ஜீரோவோ ரேசரோ வேண்டாம். தலைத்தோல் தெரியக் கூடாது.',
    },
    fringe: {
      keep: 'முன்பக்க முடியின் நீளத்தைக் குறைக்க வேண்டாம்.',
      trim: 'முன்பக்க முடியின் நுனியை மட்டும் லேசாக டிரிம் செய்யுங்கள்.',
      off: 'நெற்றியில் முடி விழாமல் செட் செய்யுங்கள். வெட்டும் முன் நீளத்தை உறுதிசெய்யுங்கள்.',
    },
    neck: {
      natural: 'கழுத்தில் முடியின் எல்லை இயல்பாக இருக்கட்டும்.',
      round: 'கழுத்தில் முடியின் எல்லையை வளைவாக வெட்டுங்கள்.',
      square: 'கழுத்தில் நேராக வெட்டி, மூலைகளைச் சதுரமாக வையுங்கள்.',
    },
    checks: [
      'இரண்டு பக்கமும் இந்த நீளம் போதுமா, இன்னும் குறைக்கலாமா?',
      'முன்பக்கம் வெட்டும் முன் எவ்வளவு நீளம் வேண்டும் என்று காட்டுகிறீர்களா?',
      'கண்ணாடியில் கழுத்துப் பகுதியையும் முழு ஹேர்கட்டையும் பார்த்துச் சொல்கிறீர்களா?',
    ],
  },
}

const order = ['top', 'sides', 'skin', 'fringe', 'neck']
const defaults = { top: 'keep', sides: 'natural', skin: false, fringe: 'keep', neck: 'natural' }
function language(lang) {
  const code = String(lang).toLowerCase().split(/[-_]/)[0]
  return Object.hasOwn(copy, code) ? copy[code] : copy.en
}

export function localLines(plan, lang) {
  const phrases = language(lang)
  return order.map((key) => {
    const value = plan?.[key]
    const valid = key === 'skin' ? typeof value === 'boolean' : typeof value === 'string'
    return phrases[key][valid && Object.hasOwn(phrases[key], value) ? value : defaults[key]]
  })
}

export function localChecks(lang) {
  return [...language(lang).checks]
}

export function detectConflict(plan = {}, changes = {}) {
  const reasons = []
  if (changes.skin === true && plan.skin !== true) {
    reasons.push('The current plan keeps the scalp covered. A zero guard or skin fade could expose it.')
  }
  const heights = ['natural', 'low', 'mid', 'high']
  if (heights.includes(plan.sides) && heights.indexOf(changes.sides) > heights.indexOf(plan.sides)) {
    reasons.push(
      plan.sides === 'natural'
        ? 'The plan keeps the sides natural. This adds a fade.'
        : 'This would take the fade higher than agreed.',
    )
  }
  for (const [key, label, levels] of [
    ['top', 'top', ['keep', 'trim', 'short']],
    ['fringe', 'front', ['keep', 'trim', 'off']],
  ]) {
    if (levels.includes(plan[key]) && levels.indexOf(changes[key]) > levels.indexOf(plan[key])) {
      reasons.push(
        key === 'fringe' && changes[key] === 'off'
          ? 'Clearing the forehead could affect the agreed front length. Confirm how to style it first.'
          : 'This would cut the ' + label + ' shorter than agreed.',
      )
    }
  }
  return reasons.join(' ')
}

// This deliberately small vocabulary can be used without sending a recording
// to a provider. Keep negations in the same clause as the words they qualify.
const terms = [
  [/ज़ीरो|जीरो|शून्य|जिरो|ಜೀರೋ|ಜಿರೋ|ஜீரோ|ஜீரொ/gu, 'zero'],
  [/ब्लेड|उस्तरा|रेज़र|ರೇಜರ್|ரேசர்/gu, 'razor'],
  [/स्किन|त्वचा|चमड़ी|ತಲೆಯ ಚರ್ಮ|ಸ್ಕಿನ್|ஸ்கின்|தலைத்தோல்/gu, 'skin'],
  [/नहीं|नही|मत|बिना|ಬೇಡ|ಮಾಡಬೇಡಿ|ಕಾಣಬಾರದು|ಬಾರದು|வேண்டாம்|கூடாது/gu, 'no'],
  [/साइड|बगल|बाज़ू|बाजू|ಬದಿಯ|ಬದಿಗಳಲ್ಲಿ|ಸೈಡ್|பக்கமும்|சைடு/gu, 'sides'],
  [/ऊपर|टॉप|ಮೇಲಿನ|ಮೇಲೆ|ಟಾಪ್|மேலே|டாப்/gu, 'top'],
  [/आगे|सामने|फ्रंट|फ्रिंज|ಮುಂದಿನ|ಫ್ರಂಟ್|முன்பக்க|முன்னாடி/gu, 'front'],
  [/गर्दन|नेकलाइन|पीछे|ಕತ್ತಿನ|கழுத்தில்|நெக்லைன்/gu, 'neck'],
  [/फ़ेड|फेड|फैड|ಫೇಡ್|ஃபேட்|பேட்/gu, 'fade'],
  [/टेपर|ಟೇಪರ್|டேப்பர்/gu, 'taper'],
  [/लो|ಲೋ|லோ/gu, 'low'],
  [/मिड|ಮಿಡ್|மிட்/gu, 'mid'],
  [/हाई|ಹೈ|ஹை/gu, 'high'],
  [/थोड़[ाेी]|हल्क[ाेी]|ಸ್ವಲ್ಪ|கொஞ்சம்|லேசாக/gu, 'slightly'],
  [/छोट[ेाी]|कम|चोट[ेाी]|ಚಿಕ್ಕ|குட்டை/gu, 'short'],
  [/ट्रिम|ट्रिमिंग|ಟ್ರಿಮ್|டிரிம்/gu, 'trim'],
  [/लंब[ेाी]|लम्ब[ेाी]|ಹಾಗೇ|அப்படியே/gu, 'long'],
  [/काट|कट|कतर|ಕತ್ತರಿಸ|வெட்ட/gu, 'cut'],
  [/गोल|राउंड|ದುಂಡ|வளைவாக/gu, 'round'],
  [/चौकोर|स्क्वायर|ಚೌಕ|சதுர/gu, 'square'],
  [/नेचुरल|नैचुरल|साधारण|ಸಹಜ|இயல்பாக/gu, 'natural'],
  [/और|लेकिन|मगर|ಆದರೆ|ಮತ್ತು|மற்றும்|ஆனால்/gu, ','],
  [/(?:^|\s)या(?=\s)|ಅಥವಾ|அல்லது/gu, 'or'],
]

function normalize(text) {
  let s = String(text || '')
    .slice(0, 1600)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/[’']/g, '')
    .replace(/[-–]/g, ' ')
    .replace(/[\r\n]+/g, ',')
  for (const [matcher, replacement] of terms) s = s.replace(matcher, ' ' + replacement + ' ')
  return s
    .replace(
      /\b(?:dont|doesnt|do not|cannot|cant|mat|nahi+n?|nai|avoid|without|never|skip|nahin|beda|vendam|wouldnt|shouldnt|wont)\b/g,
      'no',
    )
    .replace(/\b(?:upar|oopar|uper|uppar|crown)\b/g, 'top')
    .replace(/\b(?:aage|aagay|agey|saamne|bangs?|fringe)\b/g, 'front')
    .replace(/\b(?:peech[he]+|piche|gardan|neckline|nape)\b/g, 'neck')
    .replace(/\b(?:chh?ot(?:a|i|e)|kam|shorter|shorten)\b/g, 'short')
    .replace(/\b(?:thod[aei]|thor[aei]|halk[aei]|little|light(?:ly)?|just the ends|lil)\b/g, 'slightly')
    .replace(/\b(?:lamb[aei]|longer|untouched|alone|untrimmed)\b/g, 'long')
    .replace(/\b(?:gola?|rounded)\b/g, 'round')
    .replace(/\b(?:squared|chaukor)\b/g, 'square')
    .replace(/\b(?:medium|middle)\b/g, 'mid')
    .replace(/\b(?:trimmed|trimming|trims)\b/g, 'trim')
    .replace(/\b(?:ziro|z[eia]ero|0)\b/g, 'zero')
    .replace(/(?:\bnumber|नंबर)\s+zero\b/g, 'zero')
    .replace(/\b(?:skinhead|bald|takla|scalp)\b/g, 'skin')
    .replace(/\b(?:no problem|no worries|no issue)\b/g, '')
    .replace(
      /\bno (?:go|use|make it|use the|a|want a|want|need|do a|do|take it to|go to|go down to) /g,
      'no ',
    )
    .replace(/\bno (?:skin fade|zero|razor) or (?:zero|razor|skin fade)\b/g, 'no zero')
    .replace(/\s+/g, ' ')
    .trim()
}

const clarify = (question) => ({
  summary: 'The plan is unchanged.',
  changes: {},
  question,
  conflict: false,
  reason: '',
  prism: false,
})

export function localConsult(text, plan = {}, role = 'customer') {
  const phrase = normalize(text)
  // The card has no numeric fields. Never conflate the amount to remove
  // with the requested remaining length, or guess a clipper attachment.
  if (
    /\d|\b(?:inch(?:es)?|mm|cm|centimet(?:re|er)s?|millimet(?:re|er)s?|number|guard number|half|fraction|finger(?:s)?|inchh?)\b|इंच|नंबर|ಸೆಂಮೀ|ಇಂಚು|இன்ச்/u.test(
      phrase,
    )
  ) {
    return clarify(
      'Add the measurement to your notes. How much should stay, and where should the barber use that length or guard?',
    )
  }
  if (
    /\b(?:or|maybe|unsure|undecided|shouldnt|perhaps|not sure|if|higher than|lower than|between|instead of|rather than|last time|previously)\b/.test(
      phrase,
    )
  ) {
    return clarify('Which single option and area should go on the card?')
  }

  const proposals = {}
  let uncertain = false
  function request(key, value) {
    if (Object.hasOwn(proposals, key) && proposals[key] !== value) uncertain = true
    proposals[key] = value
  }
  const clauses = phrase.split(
    /[,\n;।.!?]+|\b(?:but|and|aur|lekin|magar)\b|\s+(?=no (?:skin|zero|razor|fade|taper)\b)/,
  )
  for (const raw of clauses) {
    const clause = raw.trim()
    if (!clause) continue
    const neg = /\b(?:no|not|stop|na)\b/.test(clause)
    const top = /\btop\b/.test(clause)
    const fringe = /\bfront\b/.test(clause)
    const sides = /\b(?:sides?|fade|taper|tapered|faded)\b/.test(clause)
    const neck = /\b(?:neck|back)\b/.test(clause)
    const skin =
      /\b(?:zero|razor|blade|shaved?|usta?ra|skin (?:fade|taper|dikh\w+)|(?:expose|show|to|into) (?:my |the )?skin)\b/.test(
        clause,
      ) ||
      (neg && /\bskin\b/.test(clause))
    const trim = /\b(?:trim|dust|tidy|tips|ends|slightly)\b/.test(clause)
    const short = /\bshort\b/.test(clause)
    const keep = /\b(?:long|length|as is|same|as it is)\b/.test(clause)
    if (/^(?:no|not|na)$|\b(?:no|not)\b.*\b(?:no|not)\b/.test(clause)) uncertain = true
    // A request to shave the beard or the top does not permit a skin fade.
    if (skin) {
      if (
        /\b(?:beard|eyebrows?|moustache|mustache|daadi|dadhi)\b|दाढ़ी|दाढी|ಮೀಸೆ|தாடி/u.test(clause) ||
        ((top || fringe || neck) && !sides)
      )
        uncertain = true
      else request('skin', !neg)
    }
    if (sides && !neg) {
      for (const height of ['natural', 'low', 'mid', 'high']) {
        if (clause.split(' ').includes(height)) request('sides', height)
      }
      if (/\b(?:around|above) (?:the )?ears\b/.test(clause) && /\b(?:fade|taper)\b/.test(clause))
        request('sides', 'low')
    } else if (
      neg &&
      !skin &&
      /\b(?:no fade|no taper|fade no|taper no)\b/.test(clause) &&
      !/\b(?:high|low|mid)\b/.test(clause)
    ) {
      request('sides', 'natural')
      request('skin', false)
    }
    if (neck && !neg) {
      for (const shape of ['natural', 'round', 'square']) {
        if (clause.split(' ').includes(shape)) request('neck', shape)
      }
    }
    if (top || fringe) {
      const region = top ? 'top' : 'fringe'
      if (top && fringe) uncertain = true
      else if (neg && /\b(?:touch|cut|trim|short|change|reduce|take|remove)\b/.test(clause))
        request(region, 'keep')
      else if (!neg) {
        if (
          fringe &&
          /\b(?:off (?:my |the )?forehead|clear (?:my |the )?forehead|above (?:my |the )?forehead)\b/.test(
            clause,
          )
        )
          request(region, 'off')
        else if (trim) request(region, 'trim')
        else if (short && top) request('top', 'short')
        else if (short && fringe) uncertain = true
        else if (keep || /\b(?:leave|keep)\b/.test(clause)) request(region, 'keep')
      }
    }
  }
  if (proposals.sides === 'natural' && proposals.skin === true) uncertain = true
  if (uncertain)
    return clarify('Please confirm one change at a time. Which part should change, and by how much?')
  if (!Object.keys(proposals).length) {
    return clarify(
      'Try “low fade”, “trim the top” or “round the neckline”, or adjust the card directly. Which area should change?',
    )
  }
  const changes = Object.fromEntries(
    Object.entries(proposals).filter(([key, value]) => plan[key] !== value),
  )
  const reason = detectConflict(plan, changes)
  const instructions = order
    .filter((key) => Object.hasOwn(changes, key))
    .map((key) => copy.en[key][changes[key]])
  const speaker = role === 'barber' ? 'Barber' : 'Customer'
  return {
    summary: instructions.length
      ? speaker + ' suggests a change. ' + instructions.join(' ')
      : 'This already matches the plan.',
    changes,
    question: '',
    conflict: Boolean(reason),
    reason,
    prism: false,
  }
}
