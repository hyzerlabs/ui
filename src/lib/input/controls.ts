/**
 * @hyzer-labs/ui/input: `controls`, one input vocabulary for pointer, touch,
 * pen and keyboard.
 *
 * The helper listens to the DOM and hands the app plain numbers. Positions
 * and drag deltas are 0 to 1 across the attached element (origin top-left,
 * `y` down). Zoom is a multiplicative factor per event, rotation is radians
 * per event (positive is clockwise on screen), and thresholds are CSS pixels.
 *
 * Every press ends with exactly one of `tap`, `dragend`, `altdragend` or
 * `cancel`, so a consumer can always clear what a press showed. A browser
 * `pointercancel` during a drag ends the press with `cancel`, not `dragend`.
 */
import { DEV } from 'esm-env';

const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const LONGPRESS_MS = 500;
const DOUBLETAP_MS = 300;
const DOUBLETAP_PX = 24;
const VELOCITY_WINDOW_MS = 100;
const TAN_30 = Math.tan(Math.PI / 6);

type Fn<A extends unknown[]> = (...args: A) => void;

export type PointerKind = 'mouse' | 'touch' | 'pen';

export interface ControlsOptions {
	press?: Fn<[x: number, y: number]>;
	tap?: Fn<[x: number, y: number]>;
	/** A callback (or `true`, to poll `doubletaps`) opts in to double-tap; taps are then held 300 ms. */
	doubletap?: Fn<[x: number, y: number]> | true;
	longpress?: Fn<[x: number, y: number]>;
	context?: Fn<[x: number, y: number]>;
	cancel?: Fn<[x: number, y: number]>;
	dragstart?: Fn<[x: number, y: number]>;
	drag?: Fn<[dx: number, dy: number, x: number, y: number]> | true;
	dragend?: Fn<[x: number, y: number, vx: number, vy: number]>;
	altdragstart?: Fn<[x: number, y: number]>;
	altdrag?: Fn<[dx: number, dy: number, x: number, y: number]> | true;
	altdragend?: Fn<[x: number, y: number, vx: number, vy: number]>;
	pan?: Fn<[dx: number, dy: number, x: number, y: number]> | true;
	zoom?: Fn<[factor: number, x: number, y: number]> | true;
	rotate?: Fn<[radians: number, x: number, y: number]> | true;
	tilt?: Fn<[dy: number, x: number, y: number]> | true;
	pointer?: Fn<[x: number, y: number, over: boolean]>;
	action?: Fn<[name: string, down: boolean]>;
	/** CSS px a press may move and still be a tap. `mouse` also covers pen. Default `{ touch: 10, mouse: 6 }`. */
	threshold?: number | { touch?: number; mouse?: number };
	axis?: 'x' | 'y';
	wheel?: 'zoom' | 'pan';
	wheelSpeed?: number;
	keys?: Record<string, string>;
	keyTarget?: 'window' | 'element';
	pointerTypes?: PointerKind[];
}

/** Everything since the last `take()`. */
export interface Frame {
	dx: number;
	dy: number;
	altDx: number;
	altDy: number;
	panX: number;
	panY: number;
	tilt: number;
	zoom: number;
	rotate: number;
	/** Where the last zoom happened (0 to 1); the centre when there was none. */
	zoomX: number;
	zoomY: number;
	presses: [number, number][];
	taps: [number, number][];
	doubletaps: [number, number][];
	contexts: [number, number][];
	pressed: Set<string>;
	released: Set<string>;
}

export interface Input {
	/** `{@attach input.attach}` */
	attach: (node: HTMLElement) => () => void;
	readonly pointer: {
		readonly x: number;
		readonly y: number;
		readonly over: boolean;
		readonly down: boolean;
	};
	readonly held: ReadonlySet<string>;
	readonly dragging: boolean;
	readonly altdragging: boolean;
	take(): Frame;
}

interface Contact {
	x: number;
	y: number;
	type: PointerKind;
}

type Mode = 'idle' | 'press' | 'drag' | 'multi' | 'dead';

const kindOf = (e: PointerEvent): PointerKind =>
	e.pointerType === 'touch' || e.pointerType === 'pen' ? e.pointerType : 'mouse';

const fresh = (): Frame => ({
	dx: 0,
	dy: 0,
	altDx: 0,
	altDy: 0,
	panX: 0,
	panY: 0,
	tilt: 0,
	zoom: 1,
	rotate: 0,
	zoomX: 0.5,
	zoomY: 0.5,
	presses: [],
	taps: [],
	doubletaps: [],
	contexts: [],
	pressed: new Set(),
	released: new Set()
});

export function controls(options: ControlsOptions = {}): Input {
	const o = options;
	const keys = o.keys ?? {};
	const keyTarget = o.keyTarget ?? 'window';
	const wheelMode = o.wheel ?? 'zoom';
	const wheelSpeed = o.wheelSpeed ?? 0.0015;
	const types = new Set<PointerKind>(o.pointerTypes ?? ['mouse', 'touch', 'pen']);
	const thr = {
		touch: typeof o.threshold === 'number' ? o.threshold : (o.threshold?.touch ?? 10),
		mouse: typeof o.threshold === 'number' ? o.threshold : (o.threshold?.mouse ?? 6)
	};
	const has = {
		drag: !!(o.drag || o.dragstart || o.dragend),
		altdrag: !!(o.altdrag || o.altdragstart || o.altdragend),
		pan: !!o.pan,
		zoom: !!o.zoom,
		rotate: !!o.rotate,
		tilt: !!o.tilt,
		doubletap: !!o.doubletap,
		context: typeof o.context === 'function',
		longpress: typeof o.longpress === 'function'
	};

	const call = <A extends unknown[]>(f: unknown, ...args: A) => {
		if (typeof f === 'function') (f as Fn<A>)(...args);
	};

	let acc = fresh();
	const pointerState = { x: 0, y: 0, over: false, down: false };
	const held = new Set<string>();
	let dragKind: 'drag' | 'alt' | null = null;
	let warned = false;
	let detachCurrent: (() => void) | undefined;

	const input: Input = {
		get pointer() {
			return pointerState;
		},
		held,
		get dragging() {
			return dragKind === 'drag';
		},
		get altdragging() {
			return dragKind === 'alt';
		},
		take() {
			const out = acc;
			acc = fresh();
			return out;
		},
		attach
	};

	function warnOnce() {
		if (!DEV || warned) return;
		warned = true;
		const mapped = new Set(Object.values(keys));
		const need = (gesture: string, names: string[]) => {
			const missing = names.filter((n) => !mapped.has(n));
			if (missing.length) {
				console.warn(
					`[hyzer-ui] controls: ${gesture} is enabled but keys does not map ${missing.map((n) => `"${n}"`).join(', ')}. ` +
						'Pinch, twist and multi-finger gestures need a single-pointer alternative (WCAG 2.5.1); ' +
						'map keys to the standard action names and add on-screen buttons.'
				);
			}
		};
		if (has.zoom) need('zoom', ['zoom-in', 'zoom-out']);
		if (has.rotate) need('rotate', ['rotate-left', 'rotate-right']);
		if (has.tilt) need('tilt', ['tilt-up', 'tilt-down']);
		if (has.altdrag) need('altdrag', ['rotate-left', 'rotate-right', 'tilt-up', 'tilt-down']);
	}

	function attach(node: HTMLElement): () => void {
		if (typeof window === 'undefined') return () => {};
		if (detachCurrent) {
			if (DEV) {
				console.warn(
					'[hyzer-ui] controls: this input is already attached to another element; detaching the first. Create one controls() per element.'
				);
			}
			detachCurrent();
		}
		warnOnce();

		const contacts = new Map<number, Contact>();
		const keysDown = new Map<string, string>();
		const pending: { cx: number; cy: number; timer: ReturnType<typeof setTimeout> }[] = [];
		let mode: Mode = 'idle';
		let pid = -1;
		let secondary = false;
		let pressType: PointerKind = 'mouse';
		let start: [number, number] = [0, 0];
		let last: [number, number] = [0, 0];
		let ctxFired = false;
		let longTimer: ReturnType<typeof setTimeout> | undefined;
		let samples: { t: number; x: number; y: number }[] = [];
		let swallow = false;
		let swallowTimer: ReturnType<typeof setTimeout> | undefined;
		const multi = {
			dist: 0,
			ang: 0,
			cx: 0,
			cy: 0,
			lock: null as 'pan' | 'tilt' | null,
			ax: 0,
			ay: 0,
			thr: 10
		};
		let gestureRotation = 0;

		const size = () => {
			const r = node.getBoundingClientRect();
			return { l: r.left, t: r.top, w: r.width || 1, h: r.height || 1 };
		};
		const norm = (cx: number, cy: number): [number, number] => {
			const r = size();
			return [(cx - r.l) / r.w, (cy - r.t) / r.h];
		};
		const hover = (x: number, y: number, over: boolean) => {
			pointerState.x = x;
			pointerState.y = y;
			pointerState.over = over;
			call(o.pointer, x, y, over);
		};
		const clearLong = () => {
			clearTimeout(longTimer);
			longTimer = undefined;
		};
		const velocity = (now: number): [number, number] => {
			const win = samples.filter((s) => s.t >= now - VELOCITY_WINDOW_MS);
			if (win.length < 2) return [0, 0];
			const a = win[0];
			const b = win[win.length - 1];
			const dt = (b.t - a.t) / 1000;
			return dt > 0 ? [(b.x - a.x) / dt, (b.y - a.y) / dt] : [0, 0];
		};
		const sample = (e: PointerEvent) => {
			const [x, y] = norm(e.clientX, e.clientY);
			samples.push({ t: e.timeStamp, x, y });
			if (samples.length > 32) samples.shift();
		};
		const setSwallow = () => {
			swallow = true;
			clearTimeout(swallowTimer);
			swallowTimer = setTimeout(() => (swallow = false), 100);
		};
		const releaseCapture = () => {
			try {
				node.releasePointerCapture(pid);
			} catch {
				// capture may already be gone (pointercancel)
			}
		};

		// --- actions ---------------------------------------------------
		const setAction = (a: string) => {
			const isDown = [...keysDown.values()].includes(a);
			if (isDown === held.has(a)) return;
			if (isDown) held.add(a);
			else held.delete(a);
			(isDown ? acc.pressed : acc.released).add(a);
			call(o.action, a, isDown);
		};
		const releaseAll = () => {
			const actions = new Set(keysDown.values());
			keysDown.clear();
			actions.forEach(setAction);
		};

		// --- taps ------------------------------------------------------
		const fireTap = (x: number, y: number) => {
			acc.taps.push([x, y]);
			call(o.tap, x, y);
		};
		const tapped = (x: number, y: number, cx: number, cy: number) => {
			if (!has.doubletap) return fireTap(x, y);
			const prev = pending[pending.length - 1];
			if (prev && Math.hypot(cx - prev.cx, cy - prev.cy) <= DOUBLETAP_PX) {
				clearTimeout(prev.timer);
				pending.pop();
				acc.doubletaps.push([x, y]);
				call(o.doubletap, x, y);
				return;
			}
			const entry = {
				cx,
				cy,
				timer: setTimeout(() => {
					pending.splice(pending.indexOf(entry), 1);
					fireTap(x, y);
				}, DOUBLETAP_MS)
			};
			pending.push(entry);
		};

		// --- drag lifecycle --------------------------------------------
		const endDrag = (x: number, y: number, now: number) => {
			const [vx, vy] = velocity(now);
			const wasAlt = dragKind === 'alt';
			dragKind = null;
			releaseCapture();
			setSwallow();
			if (wasAlt) call(o.altdragend, x, y, vx, vy);
			else call(o.dragend, x, y, vx, vy);
		};

		// --- pointer handlers ------------------------------------------
		const down = (e: PointerEvent) => {
			const type = kindOf(e);
			if (!types.has(type)) return;
			if (contacts.has(e.pointerId)) {
				// A stale entry: the release happened outside the element with no capture.
				// Close that press out and start fresh.
				const old = contacts.get(e.pointerId)!;
				contacts.delete(e.pointerId);
				if (contacts.size === 0) {
					const was = mode;
					clearLong();
					if (was === 'drag') releaseCapture();
					dragKind = null;
					mode = 'idle';
					pointerState.down = false;
					// A secondary press ends only in context or altdragend (C4), never cancel.
					if (!secondary && (was === 'press' || was === 'drag')) {
						const [ox, oy] = norm(old.x, old.y);
						call(o.cancel, ox, oy);
					}
				}
			}
			if (contacts.size >= 2) return;
			const isSecondary = type === 'mouse' && e.button === 2;
			if (type === 'mouse' && e.button !== 0 && !isSecondary) return;
			swallow = false;
			const [x, y] = norm(e.clientX, e.clientY);

			if (contacts.size === 1) {
				if (isSecondary) return;
				// A second contact joins: the press becomes a multi-touch gesture.
				clearLong();
				const first = [...contacts.values()][0];
				const [lx, ly] = norm(first.x, first.y);
				if (mode === 'drag') endDrag(lx, ly, e.timeStamp);
				else if (mode === 'press' && !secondary) call(o.cancel, lx, ly);
				contacts.set(e.pointerId, { x: e.clientX, y: e.clientY, type });
				mode = 'multi';
				multi.lock = has.tilt ? null : 'pan';
				multi.ax = multi.ay = 0;
				multi.thr = thr[type === 'touch' ? 'touch' : 'mouse'];
				const m = pair();
				multi.dist = m.dist;
				multi.ang = m.ang;
				multi.cx = m.cx;
				multi.cy = m.cy;
				hover(x, y, true);
				return;
			}

			if (isSecondary && !(has.context || has.altdrag)) return;
			contacts.set(e.pointerId, { x: e.clientX, y: e.clientY, type });
			pid = e.pointerId;
			secondary = isSecondary;
			pressType = type;
			mode = 'press';
			start = last = [e.clientX, e.clientY];
			ctxFired = false;
			samples = [];
			sample(e);
			if (!secondary) {
				pointerState.down = true;
				acc.presses.push([x, y]);
				call(o.press, x, y);
				if (has.longpress || (has.context && type !== 'mouse')) {
					longTimer = setTimeout(() => {
						longTimer = undefined;
						if (mode !== 'press') return;
						const [sx, sy] = norm(start[0], start[1]);
						call(o.longpress, sx, sy);
						if (has.context && pressType !== 'mouse') {
							ctxFired = true;
							acc.contexts.push([sx, sy]);
							call(o.context, sx, sy);
						}
					}, LONGPRESS_MS);
				}
			}
			hover(x, y, true);
		};

		const pair = () => {
			const [a, b] = [...contacts.values()];
			return {
				dist: Math.hypot(b.x - a.x, b.y - a.y),
				ang: Math.atan2(b.y - a.y, b.x - a.x),
				cx: (a.x + b.x) / 2,
				cy: (a.y + b.y) / 2
			};
		};

		const emitPan = (mx: number, my: number, cx: number, cy: number) => {
			const r = size();
			const [x, y] = norm(cx, cy);
			if (multi.lock === 'pan' && has.pan) {
				acc.panX += mx / r.w;
				acc.panY += my / r.h;
				call(o.pan, mx / r.w, my / r.h, x, y);
			} else if (multi.lock === 'tilt') {
				acc.tilt += my / r.h;
				call(o.tilt, my / r.h, x, y);
			}
		};

		const multiMove = () => {
			if (contacts.size !== 2) return;
			const m = pair();
			const [x, y] = norm(m.cx, m.cy);
			if (has.zoom && multi.dist > 0 && m.dist > 0 && m.dist !== multi.dist) {
				const f = m.dist / multi.dist;
				acc.zoom *= f;
				acc.zoomX = x;
				acc.zoomY = y;
				call(o.zoom, f, x, y);
			}
			if (has.rotate) {
				let d = m.ang - multi.ang;
				if (d > Math.PI) d -= 2 * Math.PI;
				else if (d < -Math.PI) d += 2 * Math.PI;
				if (d !== 0) {
					acc.rotate += d;
					call(o.rotate, d, x, y);
				}
			}
			const mx = m.cx - multi.cx;
			const my = m.cy - multi.cy;
			if (multi.lock) emitPan(mx, my, m.cx, m.cy);
			else {
				multi.ax += mx;
				multi.ay += my;
				if (Math.hypot(multi.ax, multi.ay) >= multi.thr) {
					multi.lock = Math.abs(multi.ax) <= Math.abs(multi.ay) * TAN_30 ? 'tilt' : 'pan';
					emitPan(multi.ax, multi.ay, m.cx, m.cy);
				}
			}
			multi.dist = m.dist;
			multi.ang = m.ang;
			multi.cx = m.cx;
			multi.cy = m.cy;
		};

		const move = (e: PointerEvent) => {
			const type = kindOf(e);
			if (!types.has(type)) return;
			const c = contacts.get(e.pointerId);
			const [x, y] = norm(e.clientX, e.clientY);
			if (!c) {
				if (type !== 'touch') hover(x, y, true);
				return;
			}
			c.x = e.clientX;
			c.y = e.clientY;
			hover(x, y, true);

			if (mode === 'multi') return multiMove();
			if (e.pointerId !== pid) return;
			if (mode === 'press') {
				sample(e);
				if (
					Math.hypot(e.clientX - start[0], e.clientY - start[1]) <
					thr[pressType === 'touch' ? 'touch' : 'mouse']
				) {
					return;
				}
				clearLong();
				const dx = e.clientX - start[0];
				const dy = e.clientY - start[1];
				const [sx, sy] = norm(start[0], start[1]);
				if (secondary) {
					if (!has.altdrag) {
						mode = 'dead';
						return;
					}
					dragKind = 'alt';
				} else {
					const along =
						!o.axis || (o.axis === 'x' ? Math.abs(dx) > Math.abs(dy) : Math.abs(dy) > Math.abs(dx));
					const alt = e.shiftKey && has.altdrag;
					if (!along || !(alt || has.drag)) {
						mode = 'dead';
						call(o.cancel, x, y);
						return;
					}
					dragKind = alt ? 'alt' : 'drag';
				}
				mode = 'drag';
				last = [start[0], start[1]];
				try {
					node.setPointerCapture(e.pointerId);
				} catch {
					// a synthetic event has no active pointer to capture
				}
				if (dragKind === 'alt') call(o.altdragstart, sx, sy);
				else call(o.dragstart, sx, sy);
			}
			if (mode === 'drag') {
				if (e.cancelable) e.preventDefault();
				if (samples[samples.length - 1]?.t !== e.timeStamp) sample(e);
				const r = size();
				const dx = (e.clientX - last[0]) / r.w;
				const dy = (e.clientY - last[1]) / r.h;
				last = [e.clientX, e.clientY];
				if (dragKind === 'alt') {
					acc.altDx += dx;
					acc.altDy += dy;
					call(o.altdrag, dx, dy, x, y);
				} else {
					acc.dx += dx;
					acc.dy += dy;
					call(o.drag, dx, dy, x, y);
				}
			}
		};

		const up = (e: PointerEvent) => {
			const c = contacts.get(e.pointerId);
			if (!c) return;
			contacts.delete(e.pointerId);
			const cancelled = e.type === 'pointercancel';
			// A cancelled pointer reports no usable coordinates; use the last known.
			const [x, y] = cancelled ? norm(c.x, c.y) : norm(e.clientX, e.clientY);
			if (c.type === 'touch') hover(x, y, false);
			if (contacts.size > 0) return;
			pointerState.down = false;
			const was = mode;
			mode = 'idle';
			clearLong();
			if (was === 'press') {
				if (secondary) {
					if (!cancelled && has.context) {
						acc.contexts.push([x, y]);
						call(o.context, x, y);
					}
				} else if (cancelled || ctxFired) call(o.cancel, x, y);
				else tapped(x, y, e.clientX, e.clientY);
			} else if (was === 'drag') {
				if (cancelled) {
					dragKind = null;
					releaseCapture();
					call(o.cancel, x, y);
				} else endDrag(x, y, e.timeStamp);
			}
		};

		const leave = (e: PointerEvent) => {
			if (!types.has(kindOf(e)) || contacts.has(e.pointerId)) return;
			hover(...norm(e.clientX, e.clientY), false);
		};

		// --- wheel -----------------------------------------------------
		const wheel = (e: WheelEvent) => {
			const r = size();
			const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.h : 1;
			const px = e.deltaX * scale;
			const py = e.deltaY * scale;
			const [x, y] = norm(e.clientX, e.clientY);
			const doZoom = (delta: number) => {
				const f = Math.exp(-delta * wheelSpeed * (e.ctrlKey ? 5 : 1));
				acc.zoom *= f;
				acc.zoomX = x;
				acc.zoomY = y;
				call(o.zoom, f, x, y);
			};
			const doPan = (sx: number, sy: number) => {
				// Scrolling down moves the content up, so the pan runs opposite the delta.
				acc.panX -= sx / r.w;
				acc.panY -= sy / r.h;
				call(o.pan, -sx / r.w, -sy / r.h, x, y);
			};
			if (e.ctrlKey) {
				if (!has.zoom) return;
				e.preventDefault();
				return doZoom(py);
			}
			// Horizontal delta, or Shift + wheel, is a sideways pan in both modes.
			const horizontal = e.shiftKey || Math.abs(px) > Math.abs(py);
			if (horizontal || wheelMode === 'pan') {
				if (!has.pan) return;
				e.preventDefault();
				const sx = e.shiftKey && px === 0 ? py : px;
				return doPan(sx, e.shiftKey || wheelMode === 'zoom' ? 0 : py);
			}
			if (!has.zoom) return;
			e.preventDefault();
			doZoom(py);
		};

		// Safari's trackpad rotate: only `rotation` is used. Its scale also
		// arrives as ctrlKey wheel events, so using it too would zoom twice.
		const gestureStart = (e: Event) => {
			e.preventDefault();
			gestureRotation = 0;
		};
		const gestureChange = (e: Event) => {
			e.preventDefault();
			if (!has.rotate || contacts.size >= 2) return;
			const rot = (e as Event & { rotation?: number }).rotation ?? 0;
			const d = ((rot - gestureRotation) * Math.PI) / 180;
			gestureRotation = rot;
			if (d === 0) return;
			const ge = e as Event & { clientX?: number; clientY?: number };
			const [x, y] = ge.clientX === undefined ? [0.5, 0.5] : norm(ge.clientX, ge.clientY ?? 0);
			acc.rotate += d;
			call(o.rotate, d, x, y);
		};

		// --- keys ------------------------------------------------------
		const key = (e: KeyboardEvent) => {
			const a = keys[e.code] ?? keys[e.key];
			if (a === undefined) return;
			if (e.type === 'keyup') {
				if (!keysDown.has(e.code)) return;
				e.preventDefault();
				keysDown.delete(e.code);
				return setAction(a);
			}
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			if (e.target instanceof Element && e.target.closest(EDITABLE)) return;
			e.preventDefault(); // arrows and space would scroll the page
			if (e.repeat) return;
			keysDown.set(e.code, a);
			setAction(a);
		};

		// --- misc listeners --------------------------------------------
		const clickCapture = (e: MouseEvent) => {
			if (!swallow) return;
			swallow = false;
			e.preventDefault();
			e.stopPropagation();
		};
		const contextmenu = (e: Event) => e.preventDefault();
		const nativeDragStart = (e: Event) => e.preventDefault();

		// --- element setup ---------------------------------------------
		const prevTouchAction = node.style.touchAction;
		const prevCallout = node.style.getPropertyValue('-webkit-touch-callout');
		const hadTabindex = node.hasAttribute('tabindex');
		const handlesTouch = types.has('touch') || types.has('pen');
		const gestures = has.drag || has.altdrag || has.pan || has.tilt || has.zoom || has.rotate;
		if (handlesTouch) {
			if (o.axis && has.drag) node.style.touchAction = o.axis === 'x' ? 'pan-y' : 'pan-x';
			else if (gestures) node.style.touchAction = 'none';
		}
		if (has.context) node.style.setProperty('-webkit-touch-callout', 'none');
		const keyed = Object.keys(keys).length > 0;
		if (keyed && keyTarget === 'element' && !hadTabindex) node.setAttribute('tabindex', '0');

		type Target = EventTarget;
		const listeners: [Target, string, EventListener, AddEventListenerOptions?][] = [
			[node, 'pointerdown', down as EventListener],
			[node, 'pointermove', move as EventListener],
			[node, 'pointerup', up as EventListener],
			[node, 'pointercancel', up as EventListener],
			[node, 'pointerleave', leave as EventListener],
			[node, 'click', clickCapture as EventListener, { capture: true }]
		];
		if (has.drag || has.altdrag) listeners.push([node, 'dragstart', nativeDragStart]);
		if (has.context || has.altdrag) listeners.push([node, 'contextmenu', contextmenu]);
		if (has.zoom || has.pan)
			listeners.push([node, 'wheel', wheel as EventListener, { passive: false }]);
		if (has.zoom || has.rotate) {
			listeners.push([node, 'gesturestart', gestureStart], [node, 'gesturechange', gestureChange]);
		}
		if (keyed) {
			const kt: Target = keyTarget === 'element' ? node : window;
			listeners.push(
				[kt, 'keydown', key as EventListener],
				[kt, 'keyup', key as EventListener],
				[window, 'blur', releaseAll]
			);
			if (kt === node) {
				const focusout = (e: FocusEvent) => {
					// Focus moving between children is still focus inside the element.
					if (e.relatedTarget instanceof Node && node.contains(e.relatedTarget)) return;
					releaseAll();
				};
				listeners.push([node, 'focusout', focusout as EventListener]);
			}
		}
		for (const [t, type, h, opt] of listeners) t.addEventListener(type, h, opt);

		const detach = () => {
			if (detachCurrent !== detach) return;
			detachCurrent = undefined;
			for (const [t, type, h, opt] of listeners) t.removeEventListener(type, h, opt);
			clearLong();
			clearTimeout(swallowTimer);
			pending.forEach((p) => clearTimeout(p.timer));
			pending.length = 0;
			if (mode === 'drag') releaseCapture();
			dragKind = null;
			pointerState.down = false;
			releaseAll();
			node.style.touchAction = prevTouchAction;
			if (has.context) {
				if (prevCallout) node.style.setProperty('-webkit-touch-callout', prevCallout);
				else node.style.removeProperty('-webkit-touch-callout');
			}
			if (keyed && keyTarget === 'element' && !hadTabindex) node.removeAttribute('tabindex');
		};
		detachCurrent = detach;
		return detach;
	}

	return input;
}
