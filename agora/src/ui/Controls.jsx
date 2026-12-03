// How to move around: a key, then what it does. On the placer's screen at the
// bottom left over the house (PlacePanel.jsx), in the giver's picker at the
// left of the bottom bar (GiveScreen.jsx), so the hand is explained on both.

const ROWS = {
  house: [
    ['Pinch and move', 'Turn the house'],
    ['Fist and move', 'Move the house'],
    ['Scroll', 'Look closer'],
    ['Pinch', 'Choose a part'],
  ],
  picker: [
    ['Move your hand', 'Point at a material'],
    ['Pinch', 'Choose it'],
  ],
}

// for: 'house' | 'picker'
export function Controls({ for: screen }) {
  const inline = screen === 'picker'
  return (
    <dl className={inline ? 'controls controls--inline' : 'controls'} aria-label="How to move around">
      {ROWS[screen].map(([how, what]) => (
        <div key={how}>
          <dt>{how}</dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  )
}
