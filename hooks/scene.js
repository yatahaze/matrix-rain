// The backdrop scene: dense columns of mirrored glyphs falling behind the
// conversation, every character in a column changing as it falls.
//
// How the changing works. Glyphs are drawn once in <defs> and stamped out with
// <use>, which is what keeps the file small. But <use> clones into a shadow
// tree, and DOCUMENT CSS SELECTORS DO NOT MATCH CLONED CONTENT: only inherited
// properties cross, so nothing inside a template can be animated. The <use>
// elements themselves ARE in the document, though. So each column stacks three
// <use>s of the same column SHAPE filled with different characters, and hard-
// swaps between them. Every glyph appears to mutate, for three templates and
// three tags per column.

const W = 1600
const H = 900
const ROW = 30
const ROWS = Math.ceil(H / ROW)
const COLS = 32 // tight enough to read as a grid rather than scattered columns
const SHAPES = 10
const FACES = 3 // character sets per shape, cross-faded
const PHASES = 6 // so columns do not all mutate on the same beat
const BANDS = 6
const DROPS = 2
const MIN_TAIL = 4
const MAX_TAIL = 9
const GAP = 0.07
const FADES = [0.55, 0.66, 0.76, 0.85, 0.93, 1]
const SWAP = 0.55 // seconds for a column to cycle through its faces
// The fall-in is capped well under the slow columns' own pace, or the screen
// takes a dozen seconds to fill and a short turn never gets to look like rain.
const LEAD = 2.2

// Half-width katakana, digits and marks. No  &  <  >  "  so the markup stays plain.
const GLYPHS = 'ﾊﾋﾌﾍﾎｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾏﾐﾑﾓﾔﾕﾗﾘﾙﾚﾜﾝ0123456789:=*+-.|'

function rolls(seed) {
  let a = seed >>> 0

  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const roll = rolls(0x4d415452)
const pick = () => GLYPHS[Math.floor(roll() * GLYPHS.length)]

// Where a column's drops sit. Every face of one shape shares this, so swapping
// a face changes the characters and never the layout.
function shape() {
  const drops = []

  for (let d = 0; d < DROPS; d++) {
    const len = MIN_TAIL + Math.floor(roll() * (MAX_TAIL - MIN_TAIL))
    const top = Math.floor(roll() * (ROWS - len))
    const blanks = []

    for (let i = 0; i < len; i++) {
      blanks.push(i < len - 1 && roll() < GAP)
    }
    drops.push({ top, len, blanks })
  }

  return drops
}

function face(drops, id) {
  let out = `<g id="${id}">`

  for (const { top, len, blanks } of drops) {
    for (let i = 0; i < len; i++) {
      if (blanks[i]) {
        continue
      }
      const isHead = i === len - 1
      const band = Math.min(BANDS - 1, Math.floor((i * BANDS) / len))
      const paint = isHead
        ? 'style="fill:var(--hd)" fill-opacity="1"'
        : `fill-opacity="${FADES[band]}"`
      out += `<text ${paint} y="${(top + i + 1) * ROW}">${pick()}</text>`
    }
  }

  return `${out}</g>`
}

const SHAPES_MADE = Array.from({ length: SHAPES }, () => shape())
const DEFS = SHAPES_MADE.map((drops, m) =>
  Array.from({ length: FACES }, (unused, f) => face(drops, `m${m}f${f}`)).join(''),
).join('')

// Every column's numbers, settled once, so the arriving rain and the leaving
// rain are the same rain.
const PLAN = Array.from({ length: COLS }, (unused, c) => ({
  x: (((c + 0.5) * W) / COLS).toFixed(1),
  which: Math.floor(roll() * SHAPES),
  phase: Math.floor(roll() * PHASES),
  pace: Math.floor(roll() * 6),
  stagger: roll() * 0.7,
  seen: -roll() * 18,
}))

// arriving: held above the top, then one fall in, then the endless loop.
// steady: a negative delay drops it straight into the loop, screen already full.
function columns(arriving) {
  return PLAN.map(col => {
    let stack = ''

    for (let f = 0; f < FACES; f++) {
      const cls = `sw w${col.phase * FACES + f}`
      stack +=
        `<use class="${cls}" href="#m${col.which}f${f}" y="${-H}"/>` +
        `<use class="${cls}" href="#m${col.which}f${f}"/>`
    }
    const lead = Math.min(PACES[col.pace], LEAD)
    const run = arriving
      ? `class="c v${col.pace}" style="animation-delay:${col.stagger.toFixed(2)}s,${(col.stagger + lead).toFixed(2)}s"`
      : `class="c s v${col.pace}" style="animation-delay:${col.seen.toFixed(2)}s"`

    // scale(-1,1) mirrors the glyphs, as the film's do.
    return (
      `<g transform="translate(${col.x},0) scale(-1,1)">` +
      `<g ${run}>${stack}</g></g>`
    )
  }).join('')
}

const PACES = [4, 5, 6, 7.5, 9, 11]

function style() {
  const paces = PACES.map((seconds, i) => {
    const lead = Math.min(seconds, LEAD)
    // The lead-in covers a screen height far quicker than the column's own
    // pace does, so it has to shed that speed by the handoff or the drop
    // visibly lurches. Easing to a dead stop would be just as wrong: the
    // curve has to end at the loop's velocity, which is lead/pace of the
    // lead-in's average. For a cubic-bezier that final slope is
    // (1 - y2) / (1 - x2), so x2 is pinned at 0.8 and y2 solves for it.
    const ease = `cubic-bezier(0,0.42,0.8,${(1 - 0.2 * (lead / seconds)).toFixed(3)})`

    // Two names on .c, so two of everything; .s runs fall alone and needs the
    // pace and a straight line in the first slot, not the lead-in's.
    return (
      `.v${i}{animation-duration:${lead}s,${seconds}s;` +
      `animation-timing-function:${ease},linear}` +
      `.s.v${i}{animation-duration:${seconds}s;animation-timing-function:linear}`
    )
  }).join('')
  const slots = []

  for (let p = 0; p < PHASES; p++) {
    for (let f = 0; f < FACES; f++) {
      const offset = (f * SWAP) / FACES + (p * SWAP) / (PHASES * FACES)
      slots.push(`.w${p * FACES + f}{animation-delay:${-offset.toFixed(3)}s}`)
    }
  }
  const share = (100 / FACES).toFixed(1)

  return (
    '<style>' +
    '.r{opacity:1;--g:#00ff6a;--hd:#eaffef;fill:var(--g)}' +
    // Parked above the top until its turn comes, so the screen starts empty.
    '.c{transform:translateY(-900px);animation-name:intro,fall;' +
    'animation-iteration-count:1,infinite;animation-fill-mode:forwards,none}' +
    '.s{transform:translateY(0);animation-name:fall;animation-iteration-count:infinite}' +
    paces +
    `@keyframes intro{from{transform:translateY(${-H}px)}to{transform:translateY(0)}}` +
    `@keyframes fall{from{transform:translateY(0)}to{transform:translateY(${H}px)}}` +
    `.sw{animation:swap ${SWAP}s steps(1) infinite}` +
    slots.join('') +
    `@keyframes swap{0%,${share}%{opacity:1}${(Number(share) + 0.1).toFixed(1)}%,100%{opacity:0}}` +
    '@keyframes fadeout{from{opacity:1}to{opacity:0}}' +
    '@media (prefers-color-scheme: light){.r{opacity:0.72;--g:#0a6b2f;--hd:#04381a}}' +
    '</style>'
  )
}

function sheet(body, wrap) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ` +
    'preserveAspectRatio="xMidYMid slice" font-family="monospace" font-size="26" ' +
    'font-weight="bold" text-anchor="middle">' +
    style() +
    `<defs>${DEFS}</defs>` +
    `<g${wrap}><g class="r">${body}</g></g>` +
    '</svg>'
  )
}

// Starts on an empty screen and falls in from the top, column by column.
export const RAIN_IN = sheet(columns(true), '')

// Already full, so it only has to leave.
export const RAIN_OUT = sheet(columns(false), ' style="animation:fadeout 0.75s ease-in forwards"')

export const RAIN_ALT =
  'Dense columns of mirrored green glyphs falling behind the conversation, every character changing as it falls.'
