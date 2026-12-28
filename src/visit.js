import { useEffect } from 'react'
import { hosted } from './runtime'

// A haircut takes half an hour, and the phone lies on the counter for most of
// it. Keep the plan on screen for a while after each touch, then let it sleep.
const STAY = 10 * 60 * 1000

export function useScreenOn(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return
    let lock = null,
      asked = false,
      over = false,
      timer
    async function hold() {
      clearTimeout(timer)
      timer = setTimeout(release, STAY)
      if (asked || (lock && !lock.released) || document.visibilityState !== 'visible') return
      asked = true
      try {
        lock = await navigator.wakeLock.request('screen')
        if (over) lock.release()
      } catch {
        // Low battery or an older browser. The plan still works.
      }
      asked = false
    }
    function release() {
      lock?.release().catch(() => {})
      lock = null
    }
    hold()
    document.addEventListener('visibilitychange', hold)
    document.addEventListener('pointerdown', hold)
    return () => {
      over = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hold)
      document.removeEventListener('pointerdown', hold)
      release()
    }
  }, [on])
}

/** The cut to open in the chair: one that has begun, or else the latest plan. */
export function nextVisit(saved) {
  const open = saved.filter((s) => s.plan && s.preview && s.step !== 4)
  return open.find((s) => s.visit) || open[0] || null
}

/** What the customer would say while passing the phone across. */
export const handover = {
  'en-IN': 'Please read this plan. We’ll agree on it before you cut.',
  'hi-IN': 'कृपया यह प्लान पढ़ लीजिए। काटने से पहले हम दोनों इस पर सहमत होंगे।',
  'kn-IN': 'ದಯವಿಟ್ಟು ಈ ಪ್ಲಾನ್ ಓದಿ. ಕತ್ತರಿಸುವ ಮೊದಲು ಇಬ್ಬರೂ ಒಪ್ಪಿಕೊಳ್ಳೋಣ.',
  'ta-IN': 'தயவுசெய்து இந்தத் திட்டத்தைப் படியுங்கள். வெட்டுவதற்கு முன் இருவரும் ஒப்புக்கொள்வோம்.',
  'gu-IN': 'કૃપા કરીને આ પ્લાન વાંચો. વાળ કાપતાં પહેલાં આપણે બંને એના પર સહમત થઈશું.',
  'pa-IN': 'ਕਿਰਪਾ ਕਰਕੇ ਇਹ ਪਲਾਨ ਪੜ੍ਹੋ। ਕੱਟਣ ਤੋਂ ਪਹਿਲਾਂ ਅਸੀਂ ਦੋਵੇਂ ਇਸ ਉੱਤੇ ਸਹਿਮਤ ਹੋਵਾਂਗੇ।',
  'or-IN': 'ଦୟାକରି ଏହି ପ୍ଲାନ ପଢ଼ନ୍ତୁ। କାଟିବା ପୂର୍ବରୁ ଆମେ ଦୁହେଁ ଏଥିରେ ରାଜି ହେବା।',
}

/** Keep the app itself on the phone, for salons without a signal. */
export function keepOffline() {
  if (!hosted || !navigator.serviceWorker) return
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then((worker) => {
      const send = () =>
        worker.active?.postMessage({
          keep: [
            location.href.split(/[?#]/)[0],
            ...performance.getEntriesByType('resource').map((r) => r.name),
          ],
        })
      send()
      // The shop is usually complete by then.
      setTimeout(send, 15000)
    })
    .catch(() => {})
}
