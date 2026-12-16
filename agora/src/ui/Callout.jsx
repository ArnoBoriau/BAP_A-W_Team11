const TAGS = {
  label: { width: 185.1, height: 46.7, top: 4.2, left: 8.5, cut: 11.3 },
  stat: { width: 127, height: 61, top: 3, left: 6, cut: 10 },
}
const SLANT = 0.5357
const rem = (px) => `${px / 16}rem`

export function Callout({ label, name, run, drop, up = false, right = false, stat = null, scale = 1.4 }) {
  const tag = stat ? TAGS.stat : TAGS.label
  const slant = drop * SLANT
  const from = up ? drop : 0
  const to = up ? 0 : drop
  const path = right ? `M 0 ${from} L ${slant} ${to} L ${run} ${to}` : `M ${run} ${from} L ${run - slant} ${to} L 0 ${to}`
  const shape = `M 0 0 L ${tag.width} 0 L ${tag.width} ${tag.height - tag.cut} L ${tag.width - tag.cut * 1.08} ${tag.height} L 0 ${tag.height} Z`
  const side = run + tag.width
  const span = (up ? drop : 0) + (up ? 0 : drop)
  const reach = [right ? 17 : side, right ? side : 17, up ? span + tag.height / 2 : 17, up ? 17 : span + tag.height / 2].map(Math.round).join(' ')
  return (
    <div className="callout" data-anchor={name} data-reach={reach} data-scale={scale} aria-hidden="true" style={{ '--scale': scale }}>
      <svg className="callout__target" viewBox="0 0 33 33">
        <path d="M 0 7.5 L 0 0 L 7.5 0 M 25.5 0 L 33 0 L 33 7.5 M 0 25.5 L 0 33 L 7.5 33 M 25.5 33 L 33 33 L 33 25.5" />
        <circle cx="16.5" cy="16.5" r="2.8" />
      </svg>
      <svg className="callout__line" viewBox={`0 0 ${run} ${drop}`} style={{ left: right ? 0 : rem(-run), top: up ? rem(-drop) : 0, width: rem(run), height: rem(drop) }}>
        <path d={path} pathLength="1" />
      </svg>
      <p
        className="callout__tag"
        data-stat={stat ? 'true' : undefined}
        style={{
          left: right ? rem(run - 2.3) : rem(2.3 - run - tag.width),
          top: rem((up ? -drop : drop) - tag.height / 2),
          width: rem(tag.width),
          height: rem(tag.height),
        }}
      >
        <svg viewBox={`0 0 ${tag.width} ${tag.height}`} aria-hidden="true">
          <path d={shape} />
          <rect width={tag.width} height={tag.top} />
          <rect width={tag.left} height={tag.height} />
        </svg>
        {stat ? (
          <>
            <small>{stat.caption}</small>
            <strong>{stat.value}</strong>
          </>
        ) : (
          label
        )}
      </p>
    </div>
  )
}
