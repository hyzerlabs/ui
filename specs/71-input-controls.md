# 71: Input controls and camera contract

> Builder contract. Implement against this document. The contract (C1 to C12)
> fixes behavior; the requirements (`Rn`) say what to build and where.
> Reviewer verifies each requirement and edge case as pass/fail.

### Goal

One input vocabulary for pointer, touch, pen and keyboard. It covers any
page that hosts a game or interactive canvas (2D canvas, WebGL or wasm), and
hyzer-ui's own components (Carousel first).

Pointer Events already merge mouse, touch and pen. On top of them, every app
ends up rebuilding the same gesture layer. It tells a tap from a drag, treats
pinch and wheel as zoom, maps keys to named actions, and moves the camera
from those gestures. This contract fixes the names, units and rules once, so
every page gets the same behavior from one helper.

### Context

- **Prototype:** a JS prototype of the helper drives three canvas pages:
  - a game map (press to highlight, tap to place, pinch and wheel to zoom,
    drag to pan)
  - a full-screen scene that follows the pointer
  - a scrolling page where tapping the canvas jumps to a section

  The game map also prototypes the 3D camera (`groundAt`, `zoomToward`,
  `pan`).
- **Prior art in this repo:** `Carousel.svelte`'s pointer drag (threshold,
  pointer capture, axis lock, click suppression). Carousel moves onto the
  shared helper once it ships here.
- **Prior art elsewhere:**
  - heffdotdev's `CanvasStage.svelte` is the camera behind seven 2D
    playgrounds (mosaic, kaleidoscope, feather, and others): drag to pan,
    scroll to zoom toward the cursor (`zoomAt` in
    `src/lib/playground/canvas`), double-click to recenter, and zoom 0.25 to
    4 bound to a page slider. It has no pinch, so touch can pan but not zoom.
- **Where the input layer lives:** the helper listens to the DOM and hands
  the app plain numbers. Renderers (WebGL, wasm) never add their own
  listeners.

---

## The contract

### C1. Units and coordinates

| Quantity | Unit | Notes |
|---|---|---|
| Position `x, y` | 0 to 1 across the attached element; origin top-left, `y` down | Can go past 0 or 1 while a captured drag leaves the element. |
| Drag delta `dx, dy` | Same scale as position | Not square: on a 480×640 element, `dx = 0.1` is 48 px and `dy = 0.1` is 64 px. Convert before treating them as a distance. |
| Zoom | Multiplicative factor per event; above 1 zooms in | Combine several events by multiplying, never by adding. |
| Rotation | Radians per event; positive is clockwise on screen | Clockwise because `y` points down. |
| Threshold | CSS pixels (10 touch, 6 mouse and pen; C5) | Distance rules (this threshold, and the 24 px double-tap distance in C3) are in CSS pixels, not fractions. A finger's wobble is a physical size, so it does not scale with the element. |

**Crossing into a 3D renderer.** A renderer with `v` pointing up (WebGL uv)
converts once, at the boundary: `u = x`, `v = 1 - y`. Callbacks never pass
engine coordinates. The camera (C10) takes helper coordinates (`x, y`, `y`
down) and does this conversion itself, so only an app with its own renderer
maths needs it.

### C2. Contacts

- A **contact** is a pointer that is down: a finger, a pen tip, or a mouse
  button.
- The **primary** contact is the first finger, the pen tip, or the main
  mouse button (button 0).
- The secondary mouse button (button 2) never starts a press. Released
  without moving, it produces `context`. Moved past the threshold, it
  produces `altdrag` (C3). Shift + primary drag also produces `altdrag`,
  for trackpads and one-button mice.
- Hover (a mouse or pen moving with nothing down) is reported, but is never
  a contact.
- `pointerTypes` (default all three) limits which kinds of pointer the
  helper handles. Others pass through to the browser untouched. Carousel's
  rail layout uses `['mouse']`, because the browser already pans and flings
  touch and pen better than JS can.

### C3. Events

Callbacks get plain numbers so they can pass straight into wasm exports.
Strings appear only for action names.

| Event | Arguments | Fires when |
|---|---|---|
| `press` | `x, y` | The first contact goes down. Fires at once. |
| `tap` | `x, y` | That contact lifts without passing the threshold, and no other contact joined. Delayed when `doubletap` is in use (C4.8). |
| `doubletap` | `x, y` | Two taps within 300 ms and 24 px. Opt-in: fires **instead of** both taps (C4.8). A mouse double-click counts. |
| `longpress` | `x, y` | The press is held for 500 ms without passing the threshold. |
| `context` | `x, y` | A right-click, or a `longpress` on touch. The helper suppresses the browser's own context menu on the element. |
| `cancel` | `x, y` | A press ended without a `tap` or a drag (C4). |
| `dragstart` | `x, y` | The primary contact passes the threshold. `x, y` is where the press started, not where the threshold was crossed. |
| `drag` | `dx, dy, x, y` | Every move while dragging. The first `drag` includes the movement that crossed the threshold, so no motion is lost. |
| `dragend` | `x, y, vx, vy` | The dragging contact lifts, or a second contact joins. `vx, vy` is the release velocity in position units per second, over the last 100 ms of movement (0 if the contact rested longer than that). |
| `altdragstart`, `altdrag`, `altdragend` | Same as the `drag` events | A secondary-button drag, or Shift + primary drag (C2). Same lifecycle as a drag, including ending when a second contact joins. Cameras use it to orbit. |
| `pan` | `dx, dy, x, y` | Two contacts move together (the centroid moves), or a trackpad two-finger scroll when the wheel is in pan mode (C6). |
| `zoom` | `factor, x, y` | A pinch (`x, y` is the centroid), or the wheel or a trackpad pinch (`x, y` is the cursor). |
| `rotate` | `radians, x, y` | Two contacts twist around their centroid, or Safari's trackpad rotate gesture. |
| `tilt` | `dy, x, y` | Two contacts move vertically together, and the app has enabled `tilt` (for 3D cameras). See C4.9. |
| `pointer` | `x, y, over` | Hover or contact movement. `over` is false when the pointer leaves the element or a finger lifts. |
| `action` | `name, down` | A mapped key changes a named action's state (C7). |

### C4. Press lifecycle

Every `press` ends with **exactly one** of `tap`, `dragend`, `altdragend`
(Shift + drag) or `cancel`. A secondary-button press is not a `press` (C2).
It follows the same rule, though: it ends with exactly one of `context` or
`altdragend`. Consumers can rely on this to clear anything a press showed
(a highlight, a ghost preview).

1. `press` fires immediately. Use it only for things a release can undo:
   highlighting, previewing, selecting a target. Committing on `press` breaks
   WCAG 2.5.2 (Pointer Cancellation) and lets the first finger of a pinch
   act by accident.
2. Commit on `tap`. Lifting without passing the threshold is the user
   confirming.
3. If the contact passes the threshold, it is a drag: `dragstart`, then
   `drag`s, then `dragend`. No `tap` follows.
4. If a second contact lands before the first lifts, the press becomes a
   multi-touch gesture. If it was dragging, `dragend` fires (`altdragend`
   for a Shift + drag or a secondary-button drag). If not, `cancel` fires.
   Then `pan` (or `tilt`, C4.9), `zoom` and `rotate` take over. Nothing taps
   or drags again until every contact has lifted.
5. If the browser takes the gesture (a page scroll on touch gives
   `pointercancel`), `cancel` fires. Never `tap`.
6. A `longpress` that becomes a `context` ends the press with `cancel` when
   the contact lifts.
7. After a drag, the helper swallows the native `click` that follows, so a
   link or button under the drag does not fire. Carousel needs this.
8. **Double-tap is opt-in.** With no `doubletap` handler (and nothing
   polling `doubletaps`), `tap` fires the moment the contact lifts. With one,
   the helper holds each `tap` for 300 ms:
   - no second tap arrives in time: the held `tap` fires late
   - a second tap arrives: `doubletap` fires and neither `tap` does

   The delay is the cost of telling them apart, so only apps that use
   double-tap pay it. `press` is never delayed, so a press highlight still
   appears at once.
9. **Two fingers moving together: `pan` or `tilt`.** With `tilt` enabled,
   the first movement past the threshold decides which, as axis lock does
   (C5). A mostly vertical movement (within 30° of vertical) locks the
   gesture to `tilt`. Any other movement locks it to `pan`. The lock holds
   until a contact lifts. `zoom` and `rotate` keep firing alongside either.
   Without `tilt`, two fingers moving together are always `pan`.

### C5. Threshold and axis

- Default threshold: 10 CSS px for touch, 6 CSS px for mouse and pen. Both
  are configurable.
- Optional `axis: 'x' | 'y'`. A drag only starts if the movement is mostly
  along that axis. Otherwise the browser keeps the gesture (scrolling) and
  the press ends with `cancel`. Setting `axis: 'x'` sets
  `touch-action: pan-y`, and `'y'` sets `pan-x`. This is Carousel's mode.
- With no axis, enabling `drag`, `altdrag`, `pan`, `tilt`, `zoom` or
  `rotate` sets `touch-action: none` on the element. With none of them
  enabled, the helper leaves `touch-action` alone, so the page still scrolls
  under it.

### C6. Wheel and trackpad

A mouse wheel and a trackpad two-finger scroll arrive as the same `wheel`
event. The contract resolves them like this:

| Input | `wheel: 'zoom'` (default) | `wheel: 'pan'` |
|---|---|---|
| Wheel or two-finger scroll | `zoom` toward the cursor | `pan` by the scroll delta |
| Trackpad pinch (arrives as wheel + `ctrlKey`) | `zoom` | `zoom` |
| Shift + wheel | `pan` sideways | `pan` sideways |

`'zoom'` suits maps and games. `'pan'` suits large canvases such as design
tools. Wheel listeners only attach when `zoom` or `pan` is enabled, so a
plain page keeps its scroll. Devices differ, so the zoom factor per wheel
pixel is a tuning knob: default `exp(-0.0015 × px)`, five times finer for a
trackpad pinch.

### C7. Keys and actions

- `keys` maps a key to an action name: `{ ArrowLeft: 'left', KeyA: 'left',
  Space: 'fire' }`. The lookup tries `KeyboardEvent.code` first (physical
  key, so WASD works on any keyboard layout), then `key`.
- Several keys can hold one action. The action is released when the last of
  them lifts.
- `action(name, true)` fires once per press. Key repeat is ignored.
- Mapped keys call `preventDefault()`, so arrows and space do not scroll the
  page.
- Keys are ignored while focus is in an `input`, `textarea`, `select` or
  `contenteditable`, or while Ctrl, Meta or Alt is held (browser and system
  shortcuts win).
- Losing window focus releases every held action, with `action(name, false)`
  for each.
- Keys listen on `window` by default, so a game page responds without a
  click first. With `keyTarget: 'element'`, keys work only while focus is
  inside the element. Use it on pages with more than one controlled
  element. Two elements that both listen on `window` both get every key.

**Standard action names.** These names mean the same thing everywhere, and
the camera (C10) responds to them without extra wiring:
`zoom-in`, `zoom-out`, `pan-left`, `pan-right`, `pan-up`, `pan-down`,
`rotate-left`, `rotate-right`, `tilt-up`, `tilt-down`, `home`. Apps pick
the keys.

### C8. Poll

You can also read the same input as state instead of handling events. Use
either style, or both together.

- `input.pointer`: `{ x, y, over, down }`, live.
- `input.held`: the set of actions held right now.
- `input.dragging`: whether a primary drag is in progress.
- `input.altdragging`: whether an alt-drag is in progress.
- `input.take()`: everything since the last call, then reset. Call it once
  per frame. With double-tap in use, `taps` follows C4.8: a tap appears once
  its 300 ms has passed, and taps that became a double-tap never appear.

```
{
  dx, dy,          // summed drag delta
  altDx, altDy,    // summed alt-drag delta
  panX, panY,      // summed two-finger / wheel pan
  tilt,            // summed two-finger vertical delta, when enabled
  zoom,            // product of zoom factors (1 = none)
  rotate,          // summed radians
  presses, taps, doubletaps, contexts,   // [[x, y], ...] in order
  pressed, released                      // action names, edge-triggered
}
```

Polling suits a fixed-step game loop. It also lets a wasm renderer get
everything in one call per frame, instead of one call per event.

### C9. Accessibility

- **WCAG 2.5.1 (Pointer Gestures).** Pinch, two-finger pan and twist need a
  single-pointer alternative, such as on-screen zoom and rotate buttons, or
  a zoom slider bound to the camera (the heffdotdev pattern).
  The helper cannot add those buttons, so the docs say so. The dev build
  also warns once for each enabled gesture that has no standard action
  mapped for it:
  - `zoom` without `zoom-in`/`zoom-out`
  - `rotate` without `rotate-left`/`rotate-right`
  - `tilt` without `tilt-up`/`tilt-down`
  - `altdrag` without `rotate-left`/`rotate-right` and `tilt-up`/`tilt-down`
  - a camera with `dragPan` on (C10) whose helper has no `pan-*` actions
    mapped. The camera checks this, since only it knows a drag moves the
    view. With `dragPan` off (the drag places or paints), it does not
    warn.

  This follows the dev-warning policy.
- **WCAG 2.5.7 (Dragging Movements).** Dragging needs a single-pointer,
  non-drag alternative. For cameras, the `pan-*` actions and buttons that
  trigger them cover it.
- **WCAG 2.5.2 (Pointer Cancellation).** Covered by C4: commit on `tap`,
  never on `press`.
- **Keyboard.** Every gesture has a standard action (C7), so a keyboard can
  do everything a pointer can.
- **Reduced motion.** Under `prefers-reduced-motion: reduce`, camera inertia
  (C10) is off and animated camera moves jump instead of easing.

### C10. Camera

A camera on a ground plane, driven by the events above. The same contract
covers 2D and 3D:

- 2D: a canvas transform, where "ground" is the canvas plane, as in
  heffdotdev's `CanvasStage`.
- 3D: perspective, with a ray cast onto the ground, as in the prototype's
  game map.

The camera is renderer-agnostic. It holds the state and does the maths. The
app reads the result each frame (a transform in 2D, or an eye position and
look-at target in 3D) and passes it to whatever draws.

**State:** `target` (ground point at the view's centre), `zoom` (1 = home
view), and in 3D `yaw` and `pitch`.

| Operation | Rule |
|---|---|
| `groundAt(x, y)` | The ground point under a viewport point, or none if the ray misses the ground. In 2D this always hits. |
| `zoomToward(factor, x, y)` | The ground point under `(x, y)` stays under it. `zoom` is clamped to `[zoomMin, zoomMax]` (heffdotdev: 0.25 to 4; the game map: 1 to 3). |
| `zoom` (set directly) | Setting `zoom` from outside, such as a bound slider, zooms around the view's centre. |
| `snapHome` | Option. When `zoom` reaches `zoomMin`, the view snaps back to home. This stops it drifting off after zooming in at one point and out at another. Suits a view whose home already shows everything, such as a game board. Off by default. |
| `pan(from, to)` | The ground point under `from` ends up under `to` (grab the ground). With `bounds` set, `target` is clamped inside them. Unbounded by default (heffdotdev). |
| `recenter()` | `target` back to home, `zoom` kept. This is heffdotdev's double-click. |
| `home()` | `target` and `zoom` back to home (and `yaw`/`pitch` in 3D). |
| `orbit(dYaw, dPitch)` | 3D only. Turns around `target`. `pitch` is clamped to `[minPitch, maxPitch]` so the camera cannot go under the ground or flip over the top. Nothing orbits yet, but it's in the first version. |
| Inertia | After `dragend` or two-finger `pan`, the release velocity decays to zero. Opt-in. **Later.** |

Animated moves (`recenter`, `home`) ease, or jump under reduced motion.

**Default gesture mapping.** The "In use" rows are what the playgrounds and
the game map do today. The rest is new in the first version: the missing
touch and keyboard controls, and orbit for 3D.

| Gesture | Camera | Status |
|---|---|---|
| One-finger or left-button drag | `pan` | In use |
| Wheel | `zoomToward` at the cursor | In use |
| Double-click / `doubletap` | `recenter()` | In use (double-click only) |
| Pinch, trackpad pinch | `zoomToward` at the centroid or cursor | In use (game map); New for heffdotdev |
| Two-finger move | `pan` (or `tilt` in 3D, C4.9) | New |
| `zoom-in` / `zoom-out` | `zoomToward` by a fixed step at the view's centre | New |
| `pan-*` | `pan` by a fixed fraction of the view | New |
| `home` | `home()` | New |
| Two-finger twist | `orbit` yaw (3D) | New |
| `tilt` (two fingers moving up or down together, C4.9) | `orbit` pitch (3D) | New |
| `altdrag` (right-button drag, Shift + drag) | `orbit`: horizontal is yaw, vertical is pitch (3D) | New |
| `rotate-left` / `rotate-right` | `orbit` yaw by a fixed step (3D) | New |
| `tilt-up` / `tilt-down` | `orbit` pitch by a fixed step (3D) | New |

Wheel tuning differs today: heffdotdev uses `exp(-0.0015 × deltaY)` and the
prototype uses `exp(-0.002 × px)`. The contract default is heffdotdev's
0.0015, since seven pages already feel right with it.

**Apps whose drag means something else** (a game that drags to place, a
paint app that drags to draw) turn off one-finger pan and keep two-finger
pan and pinch. The camera's `dragPan` option (default `true`) controls this.

### C11. What the prototype covers

| Contract item | Prototype | Gap |
|---|---|---|
| C1 units | Yes | |
| `press`, `tap`, `drag*`, `zoom`, `pointer`, `action` | Yes | |
| `cancel` | No | The game map clears its highlight on `pan` and `zoom` as a stand-in. A `pointercancel` leaves it stuck. |
| `doubletap`, `longpress`, `context` | No | |
| Two-finger `pan`, `rotate`, `tilt` | No | Two fingers only zoom today. |
| C4.4 after a pinch | Partly | No tap or drag after a pinch, but nothing signals it. |
| C4.7 click suppression | No | Carousel needs it. |
| C5 axis lock | No | Carousel needs it. |
| C6 wheel modes | Zoom only | Shift + wheel and pan mode are missing. |
| C7 standard actions | No | |
| C8 poll | Partly | Missing `dragging`, `altdragging`, and the alt-drag, pan, tilt, rotate, double-tap and context fields. |
| C9 dev warning | No | |
| C10 camera | 3D: `groundAt`, `zoomToward`, `pan`, `snapHome`, clamped target. 2D: heffdotdev's `CanvasStage` (pan, zoom at cursor, recenter, bound zoom) | `home()`, configurable bounds, one camera for both 2D and 3D, pinch for heffdotdev, `orbit` (yaw and pitch). Later: inertia. |

### C12. What ships

Both from `@hyzer-labs/ui/input`:

| Piece | Form | Covers |
|---|---|---|
| Input helper | Svelte attachment | C1 to C9. Carousel adopts it. |
| Camera | Plain JS, no DOM | C10, 2D and 3D. The helper's events or poll drive it, and the app's renderer reads it. |

---

## Requirements

### R1. Module and exports

A new subpath, `@hyzer-labs/ui/input`, from `src/lib/input/index.ts`:

- `controls(options)`: the input helper (C1 to C9).
- `camera2d(options)` and `camera3d(options)`: the cameras (C10).
- Their option and return types.

Wire it like `./observers`:

- `package.json` `exports` entry (`types` + `default`).
- `src/lib/exports.spec.ts` asserts the three functions.
- `src/docs/consumerSource.ts` maps `$lib/input` to `@hyzer-labs/ui/input`.
- `src/docs/manifest.ts` gets an entry for the docs page (R17).
- `src/docs/agentRules.ts` gets an import line; `src/docs/llms.ts` names the
  module in its list.

Zero runtime dependencies. Every export is SSR-safe: importable on the
server, and no `window`, `document` or `matchMedia` at module scope. Called
on the server, `attach` returns a no-op cleanup.

### R2. `controls(options)`

Returns an `Input`:

```ts
interface Input {
  attach: (node: HTMLElement) => () => void; // {@attach input.attach}
  readonly pointer: { x: number; y: number; over: boolean; down: boolean };
  readonly held: ReadonlySet<string>;
  readonly dragging: boolean;
  readonly altdragging: boolean;
  take(): Frame; // C8
}
```

Options are every C3 event as an optional callback, plus:

| Option | Type | Default | Contract |
|---|---|---|---|
| `drag`, `altdrag`, `pan`, `zoom`, `rotate`, `tilt`, `doubletap` | callback or `true` | off | `true` enables the gesture for polling only. A callback enables it too. |
| `threshold` | `number` or `{ touch, mouse }` | `{ touch: 10, mouse: 6 }` | C5. `mouse` also covers pen. |
| `axis` | `'x' \| 'y'` | none | C5 |
| `wheel` | `'zoom' \| 'pan'` | `'zoom'` | C6 |
| `wheelSpeed` | `number` | `0.0015` | C6 |
| `keys` | `Record<string, string>` | `{}` | C7 |
| `keyTarget` | `'window' \| 'element'` | `'window'` | C7 |
| `pointerTypes` | `('mouse' \| 'touch' \| 'pen')[]` | all | C2 |

Options are read once per `controls()` call. One `Input` attaches to one
element at a time; attaching a second while the first is live warns in dev
and detaches the first.

A gesture that is not enabled does nothing: no listener, no
`preventDefault`, no `touch-action`. `press`, `tap`, `cancel` and `pointer`
are always tracked; they cost nothing the page would notice.

### R3. Press, tap and drag

C4 items 1 to 8, exactly. In particular:

- `dragstart` captures the pointer (`setPointerCapture`, tolerating the
  throw a synthetic event causes). Releasing happens on `dragend`.
- `dragend` carries the C3 release velocity (R11).
- The `click` the browser dispatches after a drag's `pointerup` is stopped
  in the capture phase on the element, once. A `click` that is not part of
  that pointer sequence is never touched.
- During a drag the helper calls `preventDefault` on `pointermove`, so text
  selection does not start. A native `dragstart` (an image or link inside the
  element) is prevented while `drag` or `altdrag` is enabled.

### R4. Two contacts

C3's `pan`, `zoom`, `rotate` and `tilt`, and C4 items 4 and 9:

- Only the first two contacts count. A third is ignored until one of the
  first two lifts.
- `zoom`'s factor is the change in distance between the two contacts.
  `rotate`'s angle is the change in the angle of the line between them.
  `pan` is the centroid's movement. All three can fire in the same move.
- When one of two contacts lifts, nothing more fires until every contact
  has lifted (C4.4).
- Safari's `gesturestart`/`gesturechange` are prevented while `zoom` or
  `rotate` is enabled. Only their `rotation` is used (for `rotate`): Safari
  also reports trackpad pinch as `ctrlKey` wheel events (R6), so using
  `scale` too would zoom twice.

### R5. Timed events

- `doubletap` per C4.8, enabled by a `doubletap` callback or `true`. A mouse
  double-click is two taps by the same rule; the native `dblclick` is not
  used.
- `longpress` at 500 ms per C3. Moving past the threshold before then, or a
  second contact, cancels the timer.
- `context` per C2 and C3, only when a `context` callback is set. Then, and
  only then, the native `contextmenu` on the element is prevented, and the
  element gets `-webkit-touch-callout: none` so iOS does not show its own
  long-press menu.
- All timers clear on detach.

### R6. Wheel

C6, attached only when `zoom` or `pan` is enabled, as a non-passive
listener:

- `deltaMode` is normalized to pixels: lines × 16, pages × the element's
  height.
- Zoom factor per event: `exp(-px × wheelSpeed)`, times 5 when `ctrlKey`
  (trackpad pinch).
- Shift + wheel pans sideways. Browsers that turn Shift + wheel into
  `deltaX` already are handled the same way: horizontal delta is sideways
  pan in both wheel modes.
- Pan deltas from the wheel are in position units (pixels divided by the
  element's size), like every other `pan`.

### R7. Keys

C7 exactly, plus:

- `keyTarget: 'element'` listens on the element instead of `window`. The
  element needs to be focusable, so the helper sets `tabindex="0"` if it has
  no `tabindex` (and removes it on detach). It does not add a role or label;
  that is the app's job, and the docs say so.
- Detach releases every held action, with `action(name, false)` for each,
  the same as losing window focus.

### R8. Poll

C8, plus `zoomX` and `zoomY`: the position of the last zoom in the frame
(0.5 when none), so `camera.apply()` can zoom toward the cursor. `take()`
returns a fresh object each call, and its arrays and
sets belong to the caller. `pointer`, `held`, `dragging` and `altdragging`
are live and read-only.

### R9. `touch-action`

C5 exactly. The helper remembers the element's inline `touch-action` and
restores it on detach. A stylesheet `touch-action` is overridden by the
inline value while attached, which is the point.

### R10. Dev warnings (helper)

C9's helper-side warnings, through `DEV` from `esm-env`, once per
`controls()` call, at attach:

- `zoom` without `zoom-in` and `zoom-out` among the `keys` values.
- `rotate` without `rotate-left` and `rotate-right`.
- `tilt` without `tilt-up` and `tilt-down`.
- `altdrag` without both rotate and tilt pairs.

The message names the gesture, the missing action names, and WCAG 2.5.1. It
follows the existing warning style (`Button.svelte`, `Accordion.svelte`).

### R11. Release velocity (contract extension)

`dragend` and `altdragend` carry `vx, vy` (C3). The helper keeps the last
100 ms of moves and divides distance by time. With fewer than two samples in
that window, both are 0. Carousel's flick decision (R16) uses `vx`.

### R12. Cameras: shared interface

`camera2d` and `camera3d` return objects with the same core:

| Member | Contract |
|---|---|
| `viewport(width, height)` | Element size in CSS px. Call on mount and resize. |
| `groundAt(x, y)` | C10. Helper coordinates in, ground point out (`[x, y]` in 2D, `[x, z]` in 3D), or `null`. |
| `zoomToward(factor, x, y)` | C10. |
| `zoom` | Get and set (C10, set directly). |
| `pan(from, to)` | C10. `from` and `to` are `[x, y]` helper coordinates. |
| `recenter()`, `home()` | C10. Eased (R15). |
| `controls(extra?)` | Returns `controls()` options that apply the C10 default mapping. `extra` (including `keys`) is merged in, and the app's own callbacks run after the camera's. |
| `apply(frame)` | The poll path: applies a `take()` frame using the same mapping. |
| `onchange` (option) | Called after any change, for apps that draw on demand. |

Shared options:

| Option | Default | Contract |
|---|---|---|
| `zoomMin`, `zoomMax` | `0.25`, `4` | C10 |
| `snapHome` | `false` | C10 |
| `bounds` | none | C10, ground rectangle for `target` |
| `dragPan` | `true` | C10. `false` leaves one-finger drag to the app. |
| `doubletapRecenter` | `true` | C10 mapping. Turning on double-tap delays every `tap` by 300 ms (C4.8), so apps that act on `tap` (place, select) set it to `false`. |
| `zoomStep`, `panStep` | `1.25`, `0.1` | Key and button steps (C10 mapping) |

`controls()` warns in dev (once) when `dragPan` is on and `extra.keys` maps
none of the `pan-*` actions (C9).

### R13. `camera2d`

- Ground is the canvas plane, in canvas units. `home` option (default
  `[0, 0]`) is the ground point at the view's centre at zoom 1.
- `transform()` returns `[a, b, c, d, e, f]` in CSS px for
  `ctx.setTransform`, so the app does
  `ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.transform(...cam.transform())`.
- Wheel zoom matches heffdotdev's `zoomAt` for the same input: same factor
  formula at `wheelSpeed` 0.0015, same point kept under the cursor. A test
  pins this (Test plan).

### R14. `camera3d`

- Right-handed, `y` up, ground is the plane `y = 0` (C10).
- `home` option: `{ target: [x, z], distance, yaw, pitch }`, plus `fov` in
  degrees (default 45). `minPitch` and `maxPitch` default to 10° and 85°.
- Outputs: `eye()` and `target()` as `[x, y, z]`, `up` as `[0, 1, 0]`, and
  `fov`. Any renderer that takes eye, target, up and field of view can use
  them.
- `screenAt([x, y, z])` returns helper coordinates for a world point, or
  `null` behind the camera. Apps use it for overlays (health bars, labels).
- `zoom` is `home.distance / distance`. `zoomToward` moves eye and target
  toward the ground point by the factor, as the prototype does, so the point
  stays put.
- `orbit(dYaw, dPitch)` turns around `target`; `pitch` clamps.
- Gesture scale for the default mapping: a full-height `tilt` or vertical
  `altdrag` is 90° of pitch; a full-width horizontal `altdrag` is 180° of
  yaw; `rotate` radians apply to yaw one for one, so the ground turns with
  the fingers.

### R15. Animated moves

`recenter()` and `home()` ease over 250 ms with an ease-out curve, driven by
`requestAnimationFrame`, calling `onchange` each frame. Under
`prefers-reduced-motion: reduce` (read at call time) they jump. Any input
that moves the camera cancels a running animation.

### R16. Carousel adopts `controls`

`Carousel.svelte`'s hand-written pointer handlers (`onpointerdown`,
`onpointermove`, `onpointerup`, `onpointercancel`, the sample buffer and the
axis bookkeeping) are replaced by one `controls()`:

- `axis: 'x'`, `threshold: 8` (Carousel's current value, kept),
  `pointerTypes: ['mouse']` in rail layout, all types in single layout.
- `dragstart`, `drag` and `dragend` drive the existing `dragOffset`,
  `resist()`, rail `scrollTo` and settle logic. Deltas convert to px with
  the drag surface's width. `dragend`'s `vx` replaces `releaseVelocity()`.
  A `cancel` from the browser (`pointercancel`) settles without committing,
  as `endDrag(false)` does today.
- The attachment goes on the same drag surface as today (`dragSurfaceEl()`:
  viewport in rail, track in single), and moves when `layout` changes.
- `endRailGlide()` still runs on every `pointerdown`, before any filtering,
  through Carousel's own listener.
- Click suppression after a drag comes from the helper (R3); Carousel's
  own `dragged` gate is removed if the helper's covers it.
- Rubber band, flick speed, wrap and rail behavior are Carousel's and stay
  there.

- A second finger landing mid-drag ends the drag (C4.4). Carousel then
  settles without changing slide, as close as the contract allows to its
  old behavior of ignoring the second finger.

Otherwise no behavior change. `Carousel.svelte.spec.ts` passes without edits
to its assertions. Tests that reach into removed internals may be rewritten to
drive the same behavior through events.

### R17. Docs page

`src/routes/docs/foundation/input/+page.svelte`, following the docs page
pattern (`Example` blocks, reactive code, consumer framing, no spec or
requirement references):

- What the helper does, the press/tap/drag lifecycle, and why to commit on
  `tap`.
- A live 2D demo: `camera2d` on a canvas with pan, pinch and wheel zoom,
  double-tap to recenter, keys and on-screen zoom buttons.
- An event log demo that prints events as you use a pointer or keys.
- The poll style, with a short game-loop example.
- `camera3d` in prose and code only (no 3D renderer on the page).
- Accessibility: what the helper covers, and what the app must add (button
  alternatives, labels, focus for `keyTarget: 'element'`).

Linked from the Foundation nav next to Observers, and in the manifest.

### R18. Changelog

`CHANGELOG.md`, unreleased: **Added** `@hyzer-labs/ui/input`. **Changed**
Carousel's drag is now built on it, with no behavior change.

---

### Edge cases and error states

| Case | Expected behavior |
|---|---|
| Touch press, then the page scrolls (`touch-action` left alone) | `pointercancel` → `cancel`. No `tap`. |
| Mouse press, move 4 px, release | `tap` (under the 6 px mouse threshold). |
| Touch press, move 8 px, release | `tap` (under the 10 px touch threshold). |
| Second finger lands mid-drag | `dragend` with velocity, then two-finger gestures. No `tap` after. |
| Pinch, then one finger lifts and the other keeps moving | Nothing fires until it lifts. |
| Three fingers | Only the first two count. |
| Right-click with no `context` callback and `altdrag` off | Native context menu shows. No event. |
| Right-click with `altdrag` on (e.g. a 3D camera) | Native context menu suppressed, so a right-drag orbit doesn't open it. Docs say so. |
| Right-button drag with no `altdrag` enabled | Nothing fires. Native behavior. |
| Shift + click (no movement) | `tap`, as a plain click. Shift only matters once a drag starts. |
| Double-tap enabled, single tap | `tap` fires 300 ms late. `press` was immediate. |
| Double-tap enabled, two taps 30 px apart | Two `tap`s (outside 24 px), each 300 ms late. |
| Key held, window loses focus | `action(name, false)`. |
| Two keys map to `left`, one released | `left` stays held. |
| Mapped key while typing in an `<input>` | Ignored; the input gets the key. |
| Ctrl + mapped key | Ignored; browser shortcut wins. |
| Wheel over an element with only `tap` enabled | Page scrolls. No listener attached. |
| `deltaMode` lines (Firefox mouse wheel) | Normalized to px (× 16). |
| Detach mid-drag | `dragend` is not fired; listeners, timers, capture, `touch-action` and `tabindex` all restored. Held actions released with `action(name, false)`. |
| Synthetic `PointerEvent` (tests) | `setPointerCapture` throw is swallowed; behavior otherwise identical. |
| Server render | `controls()` and cameras construct; `attach` returns a no-op. |
| `camera3d.groundAt` above the horizon | `null`. `zoomToward` and `pan` at that point do nothing. |
| `zoomToward` past `zoomMax` | Clamped. The point under the cursor still stays put up to the clamp. |
| `snapHome`, zoom reaches `zoomMin` | `target` (and `yaw`/`pitch`) reset to home exactly, with no easing; `zoom` stays at `zoomMin`. With `zoomMin: 1` (the advised setting) this equals `home()`. |
| `pan` with `bounds` | `target` clamps; the ground stops following the cursor at the edge. |
| `orbit` past `maxPitch` | Clamped. |
| `home()` while a drag is moving the camera | The drag cancels the animation (R15). |

### Existing code to reuse

- `src/lib/observers/factory.ts`: the SSR guard and attach/teardown shape.
- `Carousel.svelte` drag code: threshold, axis decision, capture, click
  gate. Its logic moves into the helper; its tuning stays in Carousel.
- The prototype's `controls.js` (press, tap, drag, pinch, wheel, keys,
  poll) and its 3D camera maths (`groundAt`, `zoomToward`, `pan` with a
  clamped target). Port, then extend to the contract.
- heffdotdev's `zoomAt` formula for `camera2d` parity (R13).

### Test plan

Runner: **Vitest**, existing projects.

**Client: `src/lib/input/controls.svelte.spec.ts` (new).** Mounts an element
and dispatches `PointerEvent`, `WheelEvent` and `KeyboardEvent`. Uses fake
timers for double-tap and long-press. One case per edge case above that
involves the helper, plus:

- C4's "exactly one ending" holds across tap, drag, multi-touch and
  `pointercancel` sequences.
- The click after a drag is stopped; a plain click is not.
- Each gesture off: no listener effect, no `preventDefault`, no
  `touch-action`.
- `take()` sums match the callbacks' values over the same sequence.
- Each R10 warning fires once and names the missing actions; none fire
  when the actions are mapped.

**Server: `src/lib/input/camera.spec.ts` (new).** Pure maths, no DOM:

- `zoomToward` keeps the ground point under the cursor (2D and 3D).
- `pan` keeps the grabbed point under the cursor, and clamps with `bounds`.
- `snapHome` lands exactly on home.
- `orbit` clamps pitch; `screenAt(groundAt(p))` round-trips to `p`.
- `camera2d` wheel zoom matches heffdotdev's `zoomAt` for a table of inputs
  (copy the formula into the test as the oracle).
- `controls()` warns for `dragPan` without `pan-*`, and not otherwise.

**Client: `src/lib/components/Carousel.svelte.spec.ts`.** Unchanged
assertions pass (R16). Add one case each for: rail layout ignores touch
drags; a flick advances using `dragend` velocity.

**Server: `src/lib/exports.spec.ts`.** The R1 assertions.

### Gate

The full gate from `AGENTS.md` before commit:

```sh
corepack pnpm check
corepack pnpm test:unit
corepack pnpm lint
```

`pnpm` is not on `PATH`; use `corepack pnpm …` throughout, with
`export PATH="/tmp/shim:$PATH"`. Commit on a feature branch, never to
`main`.

### Write scope

New: `src/lib/input/index.ts`, `controls.ts`, `camera2d.ts`, `camera3d.ts`
(shared camera code may live in one more file), the two new test files, and
`src/routes/docs/foundation/input/+page.svelte`.

Changed: `package.json` (`exports`), `src/lib/exports.spec.ts`,
`src/lib/components/Carousel.svelte`,
`src/lib/components/Carousel.svelte.spec.ts`, `src/docs/consumerSource.ts`,
`src/docs/manifest.ts`, `src/docs/agentRules.ts`, `src/docs/llms.ts`, the
docs nav, `CHANGELOG.md`.

No new dependencies. No CSS or token changes. No change to any other
component.

### Non-goals

- Inertia (C10, later).
- Gamepad, pointer lock and pen pressure or tilt.
- Gestures with three or more fingers.
- A 3D renderer, or any renderer. The cameras output numbers only.
- Routing keys between several elements beyond `keyTarget`.
- Moving heffdotdev's `CanvasStage` onto `camera2d` (decision 5).

### Decisions (2026-12-04)

1. **Wheel default** (C6): zoom.
2. **Threshold** (C5): 10 CSS px for touch, 6 CSS px for mouse and pen.
3. **Long-press time** (C3): 500 ms.
4. **Key scope** (C7): `window` by default, configurable with `keyTarget`.
5. **heffdotdev adoption** (C10): `CanvasStage` moves onto the shared camera
   later, outside this spec.
