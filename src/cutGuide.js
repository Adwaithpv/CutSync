// Describe the reference look separately from the plan the customer can edit.
const guides = {
  crop: {
    intro: 'A tousled top, a short fringe and a neat trim just above the ears.',
    styling:
      'Work a dab of matte paste through dry hair. Pinch a few pieces at the front to break up the fringe.',
    ask: 'Can you show me where the fringe will sit when it’s dry?',
  },
  curtains: {
    intro: 'The front parts down the middle and falls softly on either side of the face.',
    styling:
      'Part your hair while it’s damp. Tuck each side behind your ears as it dries for a gentle bend.',
    ask: 'Where should I part my hair so both sides fall easily?',
  },
  curls: {
    intro: 'Full curls on top, with the sides getting shorter just above the ears.',
    styling:
      'Cup your damp curls in your palms and squeeze gently upwards. Let them dry before separating them.',
    ask: 'How much will my curls spring up when they dry?',
  },
  quiff: {
    intro: 'The front lifts up and sweeps back, with shorter sides to show off the height.',
    styling:
      'Lift the front at the roots with your fingers as you dry it. Sweep the tips back for a soft curve.',
    ask: 'Can you show me how to get that lift at home?',
  },
  buzz: {
    intro: 'Very short all over, with a smooth blend into even shorter sides.',
    styling:
      'A quick towel dry is usually enough. Brush any stubborn patches in the direction the hair grows.',
    ask: 'Can you show me how much hair the clippers will leave before we start?',
  },
  part: {
    intro: 'A sharp part on one side, with the longer top brushed neatly across.',
    styling:
      'Comb damp hair back, then nudge it forward to see where it splits. Use that line as your part.',
    ask: 'Which side does my hair naturally part on?',
  },
  wolf: {
    intro: 'Shorter layers on top give it lift. Longer ends flick out around the neck.',
    styling:
      'Lift the top with your fingers as it dries. Twist a few damp ends away from your face for that flick.',
    ask: 'Can you show me where the shortest layer will fall around my face?',
  },
  slick: {
    intro: 'The top sweeps straight back off the forehead, with the sides trimmed close.',
    styling:
      'Spread a dab of styling cream between your hands. Run it through damp hair and comb straight back.',
    ask: 'How much length do I need for the front to stay back?',
  },
  waves: {
    intro: 'Loose waves fall over the forehead and frame the eyes.',
    styling:
      'Gently squeeze the ends while damp, then let the waves dry in place. Separate them with your fingers.',
    ask: 'Where will the waves sit if I let them air dry?',
  },
  spikes: {
    intro: 'Short spikes stand up through the middle. The sides stay close almost to the top.',
    styling:
      'Rub a little matte paste between your palms. Push dry hair upwards and pinch a few tips together.',
    ask: 'Can you point out how high the short sides will go?',
  },
  ivy: {
    intro: 'A neat, short cut with just enough length at the front to brush to one side.',
    styling:
      'Brush the front diagonally while damp. Run your fingers through it once for a softer finish.',
    ask: 'Can I still sweep the front to one side without using product?',
  },
  model: {
    intro: 'Short and tidy, with a little extra length on top and soft edges.',
    styling: 'Brush the top forward while damp, then lift just the front with your fingertips.',
    ask: 'How short can we go on top before the hair starts to stick up?',
  },
  custom: {
    intro: 'What caught your eye in this look? Point out the part you want to copy.',
    styling:
      'Show your barber how your hair usually falls. Pick one detail you’d like to recreate at home.',
    ask: 'Which parts of this look can I get with my hair, and what would you change?',
  },
}

export function guideFor(cut) {
  if (cut.advice && (!cut.advice.ready || cut.advice.original)) {
    return {
      intro: cut.advice.reason,
      styling: cut.advice.plan.note || 'Check the shape before taking off any length.',
      ask: 'What can we tidy today while keeping the length I have?',
    }
  }
  const id = cut?.style?.id
  if (id === 'custom' && cut.style.closestStyle && Object.hasOwn(guides, cut.style.closestStyle)) {
    const match = guides[cut.style.closestStyle]
    return {
      intro: 'Closest shape · ' + match.intro,
      styling: match.styling,
      ask: guides.custom.ask,
    }
  }
  return Object.hasOwn(guides, id) ? guides[id] : guides.custom
}
