import React, { useEffect, useRef } from 'react'
import { Expand } from 'lucide-react'

const skin = '#e9b184',
  hair = '#2a1d18',
  mark = '#d8301f'

/** A small drawing of the head with the part in question marked, for a barber
 * who would rather look than read. */
export function PartIcon({ part, value }) {
  const back = part === 'neck'
  const low = { natural: 47, low: 40, mid: 31, high: 22 }[value] || 47
  return (
    <svg className="partIcon" viewBox="0 0 64 64" aria-hidden="true">
      {back ? (
        <>
          <path d="M22 44V60H42V44Z" fill={skin} />
          <path d="M12 35Q8 33 9 39Q10 45 15 44ZM52 35Q56 33 55 39Q54 45 49 44Z" fill={skin} />
          <path
            d={
              {
                round: 'M13 40Q9 6 32 6Q55 6 51 40Q49 53 32 54Q15 53 13 40Z',
                square: 'M13 40Q9 6 32 6Q55 6 51 40L45 53H19Z',
              }[value] || 'M13 40Q9 6 32 6Q55 6 51 40Q48 50 43 49L38 54L32 50L26 54L21 49Q16 50 13 40Z'
            }
            fill={hair}
          />
          <path
            d={
              { round: 'M17 48Q21 55 32 55.500Q43 55 47 48', square: 'M19 48V54.500H45V48' }[value] ||
              'M19 50L26 56L32 52L38 56L45 50'
            }
            fill="none"
            stroke={mark}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <path
            d="M14 60L18 46Q9 36 11 23Q15 7 33 7Q50 8 52 24L57 35L52 37V45Q51 50 40 49L42 60Z"
            fill={skin}
          />
          <path d="M18 47Q8 36 10 23Q14 5 34 5Q52 6 53 22Q44 18 38 21Q37 30 34 33L24 46Z" fill={hair} />
          {part === 'sides' && value !== 'natural' && (
            <path
              d={`M18 47Q12 40 11 ${low}Q22 ${low - 4} 36 ${low - 6}Q36 30 34 33L24 46Z`}
              fill="#8b6650"
            />
          )}
          <path
            d="M27 33Q33 30 33 37Q32 44 28 43Q24 40 27 33Z"
            fill={skin}
            stroke="#9a5f3b"
            strokeWidth="1.500"
          />
          <path d="M43 28L49 27" stroke={hair} strokeWidth="2" strokeLinecap="round" />
          <path
            d={
              {
                top: 'M12 17Q19 4 34 4Q46 4 51 13',
                fringe: 'M44 6Q55 10 54 24',
                skin: 'M17 48Q21 42 25 45Q22 36 26 31',
              }[part] || `M10 ${low - 1}Q22 ${low - 6} 37 ${low - 7}`
            }
            fill="none"
            stroke={mark}
            strokeWidth="4"
            strokeLinecap="round"
          />
          {part === 'skin' && value === false && (
            <g fill="none" stroke={mark} strokeWidth="3.500">
              <circle cx="50" cy="51" r="9" fill="#fff8e8" />
              <path d="M44 57L56 45" />
            </g>
          )}
        </>
      )}
    </svg>
  )
}

const words = {
  en: { cut: 'Haircut', later: 'Later', angle: 'Photo', front: 'Front', side: 'Side', back: 'Back', reference: 'Example', original: 'Now', finish: 'Finished', model: 'Shown on a model' }, // prettier-ignore
  hi: { cut: 'कटिंग', later: 'बाद में', angle: 'फ़ोटो', front: 'आगे', side: 'बगल', back: 'पीछे', reference: 'नमूना', original: 'अभी', finish: 'पूरा', model: 'मॉडल पर दिखाया है' }, // prettier-ignore
  kn: { cut: 'ಕಟಿಂಗ್', later: 'ನಂತರ', angle: 'ಫೋಟೋ', front: 'ಮುಂದೆ', side: 'ಬದಿ', back: 'ಹಿಂದೆ', reference: 'ಮಾದರಿ', original: 'ಈಗ', finish: 'ಮುಗಿದಿದೆ', model: 'ಮಾಡೆಲ್ ಮೇಲೆ ತೋರಿಸಿದೆ' }, // prettier-ignore
  ta: { cut: 'கட்டிங்', later: 'பிறகு', angle: 'போட்டோ', front: 'முன்', side: 'பக்கம்', back: 'பின்', reference: 'மாதிரி', original: 'இப்போது', finish: 'முடிந்தது', model: 'மாடலில் காட்டப்படுகிறது' }, // prettier-ignore
  gu: { cut: 'કટિંગ', later: 'પછી', angle: 'ફોટો', front: 'આગળ', side: 'બાજુ', back: 'પાછળ', reference: 'નમૂનો', original: 'અત્યારે', finish: 'પૂરું', model: 'મોડેલ પર બતાવ્યું છે' }, // prettier-ignore
  pa: { cut: 'ਕਟਿੰਗ', later: 'ਬਾਅਦ ਵਿੱਚ', angle: 'ਫ਼ੋਟੋ', front: 'ਅੱਗੇ', side: 'ਪਾਸਾ', back: 'ਪਿੱਛੇ', reference: 'ਨਮੂਨਾ', original: 'ਹੁਣ', finish: 'ਪੂਰਾ', model: 'ਮਾਡਲ ਉੱਤੇ ਦਿਖਾਇਆ ਹੈ' }, // prettier-ignore
  or: { cut: 'କଟିଂ', later: 'ପରେ', angle: 'ଫଟୋ', front: 'ସାମ୍ନା', side: 'ପାଖ', back: 'ପଛ', reference: 'ନମୁନା', original: 'ଏବେ', finish: 'ସରିଲା', model: 'ମଡେଲ ଉପରେ ଦେଖାଯାଇଛି' }, // prettier-ignore
}

/** The haircut, large. Photos come first and the 3D customer turns to show
 * what a portrait cannot. `view` is a photo, a side of the head, or null. */
export function HaircutView({ photos, view, choose, language, enlarge, later }) {
  const word = words[language.split('-')[0]] || words.en
  const name = { preview: later ? 'later' : 'cut', extra: 'angle' }
  const src = photos[view]
  const tabs = useRef(null)
  // On a narrow phone the row scrolls: keep the chosen view in sight.
  useEffect(() => {
    const row = tabs.current
    const on = row.querySelector('[aria-pressed="true"]')
    if (!on) return
    row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2
    row.scrollTop = on.offsetTop - (row.clientHeight - on.offsetHeight) / 2
  }, [view, language])
  const tab = (id, label, image) => (
    <button key={id} data-view={id} aria-pressed={view === id} onClick={() => choose(id)}>
      {image && <img src={image} alt="" />}
      <span lang={language}>{label}</span>
    </button>
  )
  const photo = (id) => photos[id] && tab(id, word[name[id] || id], photos[id])
  return (
    <section className="haircutView" data-photo={!!src} aria-label="The haircut">
      {src && (
        <button className="bigCut" aria-label="Open the haircut picture" onClick={enlarge}>
          <img src={src} alt="Haircut to show barber" />
          <Expand aria-hidden="true" />
        </button>
      )}
      {['front', 'side', 'back'].includes(view) && (
        <span className="onModel" lang={language}>
          {word.model}
        </span>
      )}
      <div ref={tabs} className="viewTabs" role="group" aria-label="Views of the haircut">
        {photo('finish')}
        {!later && photo('preview')}
        {photo('extra')}
        {['front', 'side', 'back'].map((id) => tab(id, word[id]))}
        {photo('reference')}
        {photo('original')}
        {later && photo('preview')}
      </div>
    </section>
  )
}
