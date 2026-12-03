# matrix-rain

Matrix digital rain behind the Claude Code conversation. It falls while Claude
is thinking and fades out when the answer lands, so the backdrop tells you
whether Claude is still working without you having to read anything.

Dense mirrored katakana on a 48-column grid, each column falling at its own
speed, every glyph mutating as it drops, and a near-white leading character at
the head of each trail. The scene eases in over half a second and fades out over
three quarters of one, rather than snapping on and off.

## Install

At the prompt of a Claude Code session:

```
/plugin install matrix-rain --marketplace yatahaze/matrix-rain
```

Answer `y` to add the marketplace, then pick a scope.

## Use

There is nothing to run. The rain appears by itself while Claude works.

`/matrix` cycles three states:

| State | What it does |
| --- | --- |
| `auto` | Rain while Claude thinks, nothing in between. The default. |
| `loud` | Rain all the time, whether Claude is working or not. |
| `off` | No backdrop. |

The choice lasts for the session.

## Requirements

The desktop app. The backdrop is drawn by the `desktop` and `mobile` surfaces
only — in a terminal session the mod loads and draws nothing, which is harmless.

## How it works

`$.theme.set` registers a backdrop scene, and a `ui.render` hook on `Backdrop`
answers it with an SVG whose animation is pure CSS. `turn.start` and
`turn.complete` move the mod between its states, and `session.stop` ends the
rain too, so interrupting Claude does not leave it falling.

Two details are worth knowing if you fork this.

**`<use>` clones into a shadow tree, and document CSS selectors do not match
cloned content.** Only inherited properties cross that boundary. Glyph colour
and fade therefore ride in as presentation attributes on the template itself and
as custom properties on an ancestor; a rule like `.r text { fill: … }` silently
matches nothing and leaves every glyph the default black.

**That also means nothing inside a template can be animated.** So the mutating
characters are done from outside: each column stacks three `<use>`s of the same
column *shape* filled with different characters and hard-swaps between them with
`steps(1)`, which costs three tags per column instead of per glyph machinery.

## Licence

MIT.
