import { createContext, useContext, useEffect, useId } from 'react'

/** Lets any step tell the 3D shop what is going on, such as the plan line
 * under the pointer. The scene forgets it when the step goes away. */
export const Stage = createContext(() => {})

export function useStage(patch) {
  const report = useContext(Stage)
  const id = useId()
  const key = JSON.stringify(patch)
  useEffect(() => {
    report(id, patch)
  }, [key])
  useEffect(() => () => report(id, null), [])
}

/** Things in the room are used by pointing at them, wherever the code for
 * that action lives. */
export const use = (prop) => window.dispatchEvent(new CustomEvent('cutsync:use', { detail: prop }))
export function useProp(prop, action) {
  useEffect(() => {
    const act = (e) => e.detail === prop && action()
    window.addEventListener('cutsync:use', act)
    return () => window.removeEventListener('cutsync:use', act)
  })
}
