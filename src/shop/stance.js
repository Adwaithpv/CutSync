// A body has weight: it gathers speed and slows down again, without overshoot.
function heavy(value) {
  let speed = 0
  return (to, pull, dt) => {
    const gap = value - to,
      push = (speed + pull * gap) * dt,
      fade = Math.exp(-pull * dt)
    speed = (speed - pull * push) * fade
    value = to + (gap + push) * fade
    return value
  }
}

/** How Monty comes to the chair and leaves it. He lifts his hands and then
 * steps in. Leaving, he steps back first and lowers them after that, so the
 * tools never cross the face of the customer. */
export function makeStance() {
  const raise = heavy(0),
    stride = heavy(1)
  return (cutting, near, dt) => ({
    work: raise(cutting ? 1 : 0, cutting ? 5.5 : 3.6, dt),
    step: stride(cutting ? 0 : near, cutting ? 3 : 7, dt),
  })
}
