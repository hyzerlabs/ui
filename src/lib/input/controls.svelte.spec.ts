import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { controls, type ControlsOptions } from './index.js';

// The element is 200 x 100 at the viewport's top-left, so client px map to
// position as x / 200 and y / 100.
const cleanups: (() => void)[] = [];

function mount(opts: ControlsOptions = {}) {
	const el = document.createElement('div');
	el.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:100px';
	document.body.append(el);
	const input = controls(opts);
	const off = input.attach(el);
	cleanups.push(() => {
		off();
		el.remove();
	});
	return { el, input, off };
}

// The dev warnings are expected noise here; the warning tests spy on their own.
beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
	cleanups.splice(0).forEach((c) => c());
	vi.useRealTimers();
	vi.restoreAllMocks();
});

type PtrInit = { id?: number; type?: string; button?: number; shift?: boolean };
function ptr(el: Element, type: string, x: number, y: number, o: PtrInit = {}) {
	const e = new PointerEvent(type, {
		pointerId: o.id ?? 1,
		pointerType: o.type ?? 'touch',
		button: o.button ?? 0,
		shiftKey: o.shift ?? false,
		clientX: x,
		clientY: y,
		bubbles: true,
		cancelable: true
	});
	el.dispatchEvent(e);
	return e;
}
const key = (
	type: 'keydown' | 'keyup',
	code: string,
	init: KeyboardEventInit = {},
	on: EventTarget = window
) => {
	const e = new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true, ...init });
	on.dispatchEvent(e);
	return e;
};
const wheel = (el: Element, init: WheelEventInit) => {
	const e = new WheelEvent('wheel', {
		bubbles: true,
		cancelable: true,
		clientX: 100,
		clientY: 50,
		...init
	});
	el.dispatchEvent(e);
	return e;
};

/** Every callback in the lifecycle, logged in order. */
function logger(
	names: string[] = ['press', 'tap', 'cancel', 'dragstart', 'dragend', 'altdragstart', 'altdragend']
) {
	const log: string[] = [];
	const opts: Record<string, unknown> = {};
	for (const n of names)
		opts[n] = (...a: number[]) => log.push(`${n}(${a.map((v) => +v.toFixed(3)).join(',')})`);
	return { log, opts: opts as ControlsOptions };
}
const endings = (log: string[]) =>
	log.filter((l) => /^(tap|dragend|altdragend|cancel)\(/.test(l)).map((l) => l.split('(')[0]);

describe('press, tap and cancel', () => {
	it('press fires at once; lifting without passing the threshold is a tap', () => {
		const { log, opts } = logger(['press', 'tap']);
		const { el } = mount(opts);
		ptr(el, 'pointerdown', 100, 50);
		expect(log).toEqual(['press(0.5,0.5)']);
		ptr(el, 'pointerup', 100, 50);
		expect(log).toEqual(['press(0.5,0.5)', 'tap(0.5,0.5)']);
	});

	it('mouse: 4 px is still a tap; touch: 8 px is still a tap', () => {
		const a = logger(['press', 'tap', 'cancel']);
		const m = mount({ ...a.opts, drag: true });
		ptr(m.el, 'pointerdown', 100, 50, { type: 'mouse' });
		ptr(m.el, 'pointermove', 104, 50, { type: 'mouse' });
		ptr(m.el, 'pointerup', 104, 50, { type: 'mouse' });
		expect(endings(a.log)).toEqual(['tap']);
		const b = logger(['press', 'tap', 'cancel']);
		const t = mount({ ...b.opts, drag: true });
		ptr(t.el, 'pointerdown', 100, 50);
		ptr(t.el, 'pointermove', 108, 50);
		ptr(t.el, 'pointerup', 108, 50);
		expect(endings(b.log)).toEqual(['tap']);
	});

	it('past the threshold with drag disabled ends in cancel, never tap', () => {
		const { log, opts } = logger(['press', 'tap', 'cancel']);
		const { el } = mount(opts);
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		ptr(el, 'pointermove', 120, 50, { type: 'mouse' });
		ptr(el, 'pointerup', 120, 50, { type: 'mouse' });
		expect(endings(log)).toEqual(['cancel']);
	});

	it('pointercancel (the browser took the gesture) is a cancel, never a tap', () => {
		const { log, opts } = logger();
		const { el } = mount(opts);
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointercancel', 0, 0);
		expect(endings(log)).toEqual(['cancel']);
		expect(log).toContain('cancel(0.5,0.5)');
	});

	it('shift + click with no movement is a plain tap', () => {
		const { log, opts } = logger(['press', 'tap', 'cancel']);
		const { el } = mount({ ...opts, altdrag: true });
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse', shift: true });
		ptr(el, 'pointerup', 100, 50, { type: 'mouse', shift: true });
		expect(endings(log)).toEqual(['tap']);
	});

	it('hover is reported through pointer(); a lifted finger reports over=false', () => {
		const seen: [number, number, boolean][] = [];
		const { el, input } = mount({ pointer: (x, y, over) => seen.push([x, y, over]) });
		ptr(el, 'pointermove', 50, 25, { type: 'mouse' });
		expect(seen.at(-1)).toEqual([0.25, 0.25, true]);
		expect(input.pointer).toMatchObject({ over: true, down: false });
		ptr(el, 'pointerdown', 100, 50);
		expect(input.pointer.down).toBe(true);
		ptr(el, 'pointerup', 100, 50);
		expect(seen.at(-1)).toEqual([0.5, 0.5, false]);
		expect(input.pointer.down).toBe(false);
	});
});

describe('drag', () => {
	it('dragstart is where the press began; the first drag includes the threshold movement; no tap follows', () => {
		const a = logger();
		const drags: number[][] = [];
		const { el, input } = mount({ ...a.opts, drag: (dx, dy, x, y) => drags.push([dx, dy, x, y]) });
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		ptr(el, 'pointermove', 104, 50, { type: 'mouse' });
		expect(drags).toEqual([]);
		ptr(el, 'pointermove', 120, 60, { type: 'mouse' });
		expect(a.log).toContain('dragstart(0.5,0.5)');
		expect(drags).toEqual([[0.1, 0.1, 0.6, 0.6]]);
		expect(input.dragging).toBe(true);
		ptr(el, 'pointermove', 140, 60, { type: 'mouse' });
		expect(drags[1][0]).toBeCloseTo(0.1);
		ptr(el, 'pointerup', 140, 60, { type: 'mouse' });
		expect(endings(a.log)).toEqual(['dragend']);
		expect(input.dragging).toBe(false);
	});

	it('dragend carries a release velocity for a fast flick and zero after a rest', async () => {
		const ends: number[][] = [];
		const { el } = mount({ drag: true, dragend: (_x, _y, vx, vy) => ends.push([vx, vy]) });
		ptr(el, 'pointerdown', 20, 50);
		await new Promise((r) => setTimeout(r, 10));
		ptr(el, 'pointermove', 60, 50);
		await new Promise((r) => setTimeout(r, 10));
		ptr(el, 'pointermove', 100, 50);
		ptr(el, 'pointerup', 100, 50);
		expect(ends[0][0]).toBeGreaterThan(0);
		expect(ends[0][1]).toBe(0);

		ptr(el, 'pointerdown', 20, 50);
		ptr(el, 'pointermove', 60, 50);
		await new Promise((r) => setTimeout(r, 150));
		ptr(el, 'pointerup', 60, 50);
		expect(ends[1]).toEqual([0, 0]);
	});

	it('swallows the click after a drag, once; a plain click passes', () => {
		const { el } = mount({ drag: true });
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		ptr(el, 'pointermove', 140, 50, { type: 'mouse' });
		ptr(el, 'pointerup', 140, 50, { type: 'mouse' });
		const first = new MouseEvent('click', { bubbles: true, cancelable: true });
		el.dispatchEvent(first);
		expect(first.defaultPrevented).toBe(true);
		const second = new MouseEvent('click', { bubbles: true, cancelable: true });
		el.dispatchEvent(second);
		expect(second.defaultPrevented).toBe(false);
	});

	it('prevents text selection on drag moves and the native dragstart', () => {
		const { el } = mount({ drag: true });
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		expect(ptr(el, 'pointermove', 104, 50, { type: 'mouse' }).defaultPrevented).toBe(false);
		expect(ptr(el, 'pointermove', 140, 50, { type: 'mouse' }).defaultPrevented).toBe(true);
		const native = new Event('dragstart', { bubbles: true, cancelable: true });
		el.dispatchEvent(native);
		expect(native.defaultPrevented).toBe(true);
	});

	it('axis: a drag across the axis ends in cancel and the helper sets touch-action', () => {
		const { log, opts } = logger();
		const { el } = mount({ ...opts, drag: true, axis: 'x' });
		expect(el.style.touchAction).toBe('pan-y');
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointermove', 104, 90);
		ptr(el, 'pointerup', 104, 90);
		expect(endings(log)).toEqual(['cancel']);
		expect(log).not.toContain('dragstart(0.5,0.5)');
	});

	it('detach mid-drag fires no dragend and restores touch-action', () => {
		const { log, opts } = logger();
		const el = document.createElement('div');
		el.style.cssText =
			'position:fixed;left:0;top:0;width:200px;height:100px;touch-action:manipulation';
		document.body.append(el);
		const input = controls({ ...opts, drag: true });
		const off = input.attach(el);
		expect(el.style.touchAction).toBe('none');
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointermove', 140, 50);
		off();
		expect(log.some((l) => l.startsWith('dragend'))).toBe(false);
		expect(el.style.touchAction).toBe('manipulation');
		expect(input.dragging).toBe(false);
		el.remove();
	});
});

describe('alt-drag and context', () => {
	it('shift + primary drag and a right-button drag are alt-drags', () => {
		const a = logger();
		const alts: number[][] = [];
		const { el, input } = mount({
			...a.opts,
			drag: true,
			altdrag: (dx, dy) => alts.push([dx, dy])
		});
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse', shift: true });
		ptr(el, 'pointermove', 140, 50, { type: 'mouse', shift: true });
		expect(input.altdragging).toBe(true);
		expect(input.dragging).toBe(false);
		ptr(el, 'pointerup', 140, 50, { type: 'mouse' });
		expect(endings(a.log)).toEqual(['altdragend']);
		expect(alts).toHaveLength(1);

		ptr(el, 'pointerdown', 100, 50, { type: 'mouse', button: 2 });
		ptr(el, 'pointermove', 140, 50, { type: 'mouse' });
		ptr(el, 'pointerup', 140, 50, { type: 'mouse', button: 2 });
		expect(a.log.filter((l) => l.startsWith('press'))).toHaveLength(1);
		expect(endings(a.log)).toEqual(['altdragend', 'altdragend']);
	});

	it('a right-click is context and the native menu is suppressed; with no callback the menu is left alone', () => {
		const ctx: number[][] = [];
		const { el } = mount({ context: (x, y) => ctx.push([x, y]) });
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse', button: 2 });
		ptr(el, 'pointerup', 100, 50, { type: 'mouse', button: 2 });
		expect(ctx).toEqual([[0.5, 0.5]]);
		const menu = new Event('contextmenu', { bubbles: true, cancelable: true });
		el.dispatchEvent(menu);
		expect(menu.defaultPrevented).toBe(true);

		const log: string[] = [];
		const plain = mount({ press: () => log.push('press'), tap: () => log.push('tap') });
		ptr(plain.el, 'pointerdown', 100, 50, { type: 'mouse', button: 2 });
		ptr(plain.el, 'pointerup', 100, 50, { type: 'mouse', button: 2 });
		expect(log).toEqual([]);
		const native = new Event('contextmenu', { bubbles: true, cancelable: true });
		plain.el.dispatchEvent(native);
		expect(native.defaultPrevented).toBe(false);
	});

	it('a touch long-press fires longpress then context at 500 ms, and the lift is a cancel', () => {
		vi.useFakeTimers();
		const { log, opts } = logger(['press', 'tap', 'cancel', 'longpress', 'context']);
		const { el } = mount(opts);
		ptr(el, 'pointerdown', 100, 50);
		vi.advanceTimersByTime(499);
		expect(log).toEqual(['press(0.5,0.5)']);
		vi.advanceTimersByTime(1);
		expect(log).toEqual(['press(0.5,0.5)', 'longpress(0.5,0.5)', 'context(0.5,0.5)']);
		ptr(el, 'pointerup', 100, 50);
		expect(endings(log)).toEqual(['cancel']);
	});

	it('moving past the threshold cancels the long-press timer', () => {
		vi.useFakeTimers();
		const { log, opts } = logger(['press', 'longpress']);
		const { el } = mount({ ...opts, drag: true });
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointermove', 140, 50);
		vi.advanceTimersByTime(600);
		expect(log.some((l) => l.startsWith('longpress'))).toBe(false);
	});
});

describe('double-tap', () => {
	it('without a doubletap handler tap fires at once', () => {
		vi.useFakeTimers();
		const { log, opts } = logger(['press', 'tap']);
		const { el } = mount(opts);
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointerup', 100, 50);
		expect(endings(log)).toEqual(['tap']);
	});

	it('a single tap fires 300 ms late; press was immediate', () => {
		vi.useFakeTimers();
		const { log, opts } = logger(['press', 'tap', 'doubletap']);
		const { el } = mount(opts);
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointerup', 100, 50);
		expect(log).toEqual(['press(0.5,0.5)']);
		vi.advanceTimersByTime(300);
		expect(log).toEqual(['press(0.5,0.5)', 'tap(0.5,0.5)']);
	});

	it('two quick taps are one doubletap and neither tap', () => {
		vi.useFakeTimers();
		const { log, opts } = logger(['press', 'tap', 'doubletap']);
		const { el, input } = mount(opts);
		for (let i = 0; i < 2; i++) {
			ptr(el, 'pointerdown', 100, 50);
			ptr(el, 'pointerup', 100, 50);
			vi.advanceTimersByTime(100);
		}
		vi.advanceTimersByTime(1000);
		expect(log.filter((l) => l.startsWith('doubletap'))).toHaveLength(1);
		expect(log.some((l) => l.startsWith('tap'))).toBe(false);
		const frame = input.take();
		expect(frame.doubletaps).toHaveLength(1);
		expect(frame.taps).toHaveLength(0);
	});

	it('two taps 30 px apart are two taps, each 300 ms late', () => {
		vi.useFakeTimers();
		const { log, opts } = logger(['press', 'tap', 'doubletap']);
		const { el } = mount(opts);
		ptr(el, 'pointerdown', 50, 50);
		ptr(el, 'pointerup', 50, 50);
		vi.advanceTimersByTime(100);
		ptr(el, 'pointerdown', 80, 50);
		ptr(el, 'pointerup', 80, 50);
		expect(log.some((l) => l.startsWith('tap'))).toBe(false);
		vi.advanceTimersByTime(300);
		expect(log.filter((l) => l.startsWith('tap'))).toHaveLength(2);
		expect(log.some((l) => l.startsWith('doubletap'))).toBe(false);
	});

	it('doubletap: true enables it for polling only', () => {
		vi.useFakeTimers();
		const { el, input } = mount({ doubletap: true });
		for (let i = 0; i < 2; i++) {
			ptr(el, 'pointerdown', 100, 50);
			ptr(el, 'pointerup', 100, 50);
		}
		expect(input.take().doubletaps).toEqual([[0.5, 0.5]]);
	});
});

describe('two contacts', () => {
	it('a second finger mid-drag ends the drag with dragend, then zoom, pan and rotate fire; no tap after', () => {
		const a = logger();
		const zooms: number[] = [];
		const pans: number[][] = [];
		const rots: number[] = [];
		const { el } = mount({
			...a.opts,
			drag: true,
			zoom: (f) => zooms.push(f),
			pan: (dx, dy) => pans.push([dx, dy]),
			rotate: (r) => rots.push(r)
		});
		ptr(el, 'pointerdown', 50, 50, { id: 1 });
		ptr(el, 'pointermove', 70, 50, { id: 1 });
		ptr(el, 'pointerdown', 150, 50, { id: 2 });
		expect(endings(a.log)).toEqual(['dragend']);
		ptr(el, 'pointermove', 170, 50, { id: 2 }); // spread 80 -> 100: zoom 1.25, centroid +10
		expect(zooms[0]).toBeCloseTo(1.25);
		expect(pans[0][0]).toBeCloseTo(10 / 200);
		ptr(el, 'pointermove', 170, 80, { id: 2 }); // twists clockwise (y grows)
		expect(rots.at(-1)).toBeGreaterThan(0);
		ptr(el, 'pointerup', 170, 80, { id: 2 });
		ptr(el, 'pointermove', 90, 50, { id: 1 }); // nothing fires after one lifts
		ptr(el, 'pointerup', 90, 50, { id: 1 });
		expect(endings(a.log)).toEqual(['dragend']);
		expect(zooms).toHaveLength(2);
	});

	it('a second finger on a plain press cancels it', () => {
		const { log, opts } = logger();
		const { el } = mount({ ...opts, zoom: true });
		ptr(el, 'pointerdown', 50, 50, { id: 1 });
		ptr(el, 'pointerdown', 150, 50, { id: 2 });
		expect(endings(log)).toEqual(['cancel']);
		ptr(el, 'pointerup', 150, 50, { id: 2 });
		ptr(el, 'pointerup', 50, 50, { id: 1 });
		expect(endings(log)).toEqual(['cancel']);
	});

	it('only the first two contacts count', () => {
		const zooms: number[] = [];
		const { el } = mount({ zoom: (f) => zooms.push(f) });
		ptr(el, 'pointerdown', 50, 50, { id: 1 });
		ptr(el, 'pointerdown', 150, 50, { id: 2 });
		ptr(el, 'pointerdown', 100, 90, { id: 3 });
		ptr(el, 'pointermove', 100, 10, { id: 3 });
		expect(zooms).toEqual([]);
		ptr(el, 'pointermove', 170, 50, { id: 2 });
		expect(zooms).toHaveLength(1);
	});

	it('with tilt enabled a vertical two-finger move locks to tilt, a sideways one to pan', () => {
		const tilts: number[] = [];
		const pans: number[] = [];
		const run = (dx: number, dy: number) => {
			tilts.length = pans.length = 0;
			const { el } = mount({ tilt: (d) => tilts.push(d), pan: (d) => pans.push(d) });
			ptr(el, 'pointerdown', 50, 50, { id: 1 });
			ptr(el, 'pointerdown', 150, 50, { id: 2 });
			ptr(el, 'pointermove', 50 + dx, 50 + dy, { id: 1 });
			ptr(el, 'pointermove', 150 + dx, 50 + dy, { id: 2 });
			ptr(el, 'pointerup', 150 + dx, 50 + dy, { id: 2 });
			ptr(el, 'pointerup', 50 + dx, 50 + dy, { id: 1 });
		};
		run(0, 30);
		expect(tilts.length).toBeGreaterThan(0);
		expect(pans).toEqual([]);
		run(30, 5);
		expect(pans.length).toBeGreaterThan(0);
		expect(tilts).toEqual([]);
	});

	it('without tilt two fingers moving together are always pan', () => {
		const pans: number[][] = [];
		const { el } = mount({ pan: (dx, dy) => pans.push([dx, dy]) });
		ptr(el, 'pointerdown', 50, 50, { id: 1 });
		ptr(el, 'pointerdown', 150, 50, { id: 2 });
		ptr(el, 'pointermove', 50, 70, { id: 1 });
		ptr(el, 'pointermove', 150, 70, { id: 2 });
		expect(pans.length).toBeGreaterThan(0);
		expect(pans[0][1]).toBeGreaterThan(0);
	});
});

describe('exactly one ending per press', () => {
	it('holds across tap, drag, multi-touch and pointercancel sequences', () => {
		const { log, opts } = logger();
		const { el } = mount({ ...opts, drag: true, zoom: true });
		// tap
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointerup', 100, 50);
		// drag
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointermove', 150, 50);
		ptr(el, 'pointerup', 150, 50);
		// multi-touch
		ptr(el, 'pointerdown', 50, 50, { id: 1 });
		ptr(el, 'pointerdown', 150, 50, { id: 2 });
		ptr(el, 'pointerup', 150, 50, { id: 2 });
		ptr(el, 'pointerup', 50, 50, { id: 1 });
		// pointercancel, plain and mid-drag
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointercancel', 0, 0);
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointermove', 150, 50);
		ptr(el, 'pointercancel', 0, 0);
		const presses = log.filter((l) => l.startsWith('press')).length;
		expect(presses).toBe(5);
		expect(endings(log)).toEqual(['tap', 'dragend', 'cancel', 'cancel', 'cancel']);
	});
});

describe('wheel and trackpad', () => {
	it('zooms toward the cursor by exp(-px * 0.0015); trackpad pinch is five times finer', () => {
		const zooms: number[][] = [];
		const { el } = mount({ zoom: (f, x, y) => zooms.push([f, x, y]) });
		wheel(el, { deltaY: -100 });
		expect(zooms[0][0]).toBeCloseTo(Math.exp(0.15));
		expect(zooms[0].slice(1)).toEqual([0.5, 0.5]);
		wheel(el, { deltaY: -100, ctrlKey: true });
		expect(zooms[1][0]).toBeCloseTo(Math.exp(0.75));
	});

	it('normalizes line and page deltas to px', () => {
		const zooms: number[] = [];
		const { el } = mount({ zoom: (f) => zooms.push(f) });
		wheel(el, { deltaY: 3, deltaMode: 1 });
		expect(zooms[0]).toBeCloseTo(Math.exp(-48 * 0.0015));
		wheel(el, { deltaY: 1, deltaMode: 2 });
		expect(zooms[1]).toBeCloseTo(Math.exp(-100 * 0.0015)); // one page is the element's height
	});

	it('wheel: pan pans by the scroll delta; shift + wheel pans sideways in both modes', () => {
		const pans: number[][] = [];
		const { el } = mount({ wheel: 'pan', pan: (dx, dy) => pans.push([dx, dy]), zoom: true });
		wheel(el, { deltaY: 50 });
		expect(pans[0][0]).toBeCloseTo(0);
		expect(pans[0][1]).toBeCloseTo(-0.5);
		wheel(el, { deltaY: 40, shiftKey: true });
		expect(pans[1][0]).toBeCloseTo(-0.2);
		expect(pans[1][1]).toBeCloseTo(0);
		const z = mount({ pan: (dx, dy) => pans.push([dx, dy]), zoom: true });
		wheel(z.el, { deltaX: 20 });
		expect(pans[2]).toEqual([-0.1, -0]);
	});

	it('with only tap enabled there is no wheel listener: the page scrolls', () => {
		const { el } = mount({ tap: () => {} });
		expect(wheel(el, { deltaY: 100 }).defaultPrevented).toBe(false);
		expect(el.style.touchAction).toBe('');
	});

	it('prevents the page scroll when it handles the wheel', () => {
		const { el } = mount({ zoom: true });
		expect(wheel(el, { deltaY: 100 }).defaultPrevented).toBe(true);
	});
});

describe('keys and actions', () => {
	it('fires once per press (repeat ignored), looks up code before key, and prevents default', () => {
		const calls: [string, boolean][] = [];
		mount({ keys: { KeyA: 'left', ArrowLeft: 'left' }, action: (n, d) => calls.push([n, d]) });
		const e = key('keydown', 'KeyA');
		expect(e.defaultPrevented).toBe(true);
		key('keydown', 'KeyA', { repeat: true });
		expect(calls).toEqual([['left', true]]);
		key('keyup', 'KeyA');
		expect(calls).toEqual([
			['left', true],
			['left', false]
		]);
	});

	it('an action stays held until the last of its keys lifts', () => {
		const { input } = mount({ keys: { KeyA: 'left', ArrowLeft: 'left' } });
		key('keydown', 'KeyA');
		key('keydown', 'ArrowLeft');
		key('keyup', 'KeyA');
		expect(input.held.has('left')).toBe(true);
		key('keyup', 'ArrowLeft');
		expect(input.held.has('left')).toBe(false);
	});

	it('ignores keys typed into an input and Ctrl/Meta/Alt combos', () => {
		const calls: string[] = [];
		mount({ keys: { KeyA: 'left' }, action: (n) => calls.push(n) });
		const field = document.createElement('input');
		document.body.append(field);
		const e = key('keydown', 'KeyA', {}, field);
		expect(e.defaultPrevented).toBe(false);
		field.remove();
		expect(key('keydown', 'KeyA', { ctrlKey: true }).defaultPrevented).toBe(false);
		expect(calls).toEqual([]);
	});

	it('losing window focus releases every held action', () => {
		const calls: [string, boolean][] = [];
		mount({ keys: { KeyA: 'left', Space: 'fire' }, action: (n, d) => calls.push([n, d]) });
		key('keydown', 'KeyA');
		key('keydown', 'Space');
		window.dispatchEvent(new Event('blur'));
		expect(
			calls
				.filter(([, d]) => !d)
				.map(([n]) => n)
				.sort()
		).toEqual(['fire', 'left']);
	});

	it('detach releases held actions', () => {
		const calls: [string, boolean][] = [];
		const { off } = mount({ keys: { KeyA: 'left' }, action: (n, d) => calls.push([n, d]) });
		key('keydown', 'KeyA');
		off();
		expect(calls.at(-1)).toEqual(['left', false]);
	});

	it("keyTarget 'element' works only inside the element and manages tabindex", () => {
		const calls: string[] = [];
		const { el, off } = mount({
			keys: { KeyA: 'left' },
			keyTarget: 'element',
			action: (n) => calls.push(n)
		});
		expect(el.getAttribute('tabindex')).toBe('0');
		key('keydown', 'KeyA');
		expect(calls).toEqual([]);
		key('keydown', 'KeyA', {}, el);
		expect(calls).toEqual(['left']);
		off();
		expect(el.hasAttribute('tabindex')).toBe(false);
	});
});

describe('poll', () => {
	it('take() sums match the callbacks and reset on each call', () => {
		const pushed = { dx: 0, zoom: 1, taps: 0 };
		const { el, input } = mount({
			drag: (dx) => (pushed.dx += dx),
			zoom: (f) => (pushed.zoom *= f),
			tap: () => pushed.taps++,
			keys: { KeyA: 'left' }
		});
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		ptr(el, 'pointermove', 130, 50, { type: 'mouse' });
		ptr(el, 'pointermove', 150, 50, { type: 'mouse' });
		ptr(el, 'pointerup', 150, 50, { type: 'mouse' });
		wheel(el, { deltaY: -100 });
		wheel(el, { deltaY: -50 });
		ptr(el, 'pointerdown', 10, 10, { type: 'mouse' });
		ptr(el, 'pointerup', 10, 10, { type: 'mouse' });
		key('keydown', 'KeyA');
		key('keyup', 'KeyA');
		const f = input.take();
		expect(f.dx).toBeCloseTo(pushed.dx);
		expect(f.dx).toBeCloseTo(0.25);
		expect(f.zoom).toBeCloseTo(pushed.zoom);
		expect(f.taps).toHaveLength(pushed.taps);
		expect(f.presses).toHaveLength(2);
		expect([...f.pressed]).toEqual(['left']);
		expect([...f.released]).toEqual(['left']);
		const again = input.take();
		expect(again).not.toBe(f);
		expect(again).toMatchObject({ dx: 0, zoom: 1, taps: [], presses: [] });
	});
});

describe('options', () => {
	it('pointerTypes leaves other pointers to the browser, and touch-action alone', () => {
		const { log, opts } = logger();
		const { el } = mount({ ...opts, drag: true, pointerTypes: ['mouse'] });
		expect(el.style.touchAction).toBe('');
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointerup', 100, 50);
		expect(log).toEqual([]);
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		expect(log).toEqual(['press(0.5,0.5)']);
	});

	it('a gesture that is not enabled does nothing: no touch-action, no preventDefault', () => {
		const { el } = mount({ tap: () => {} });
		expect(el.style.touchAction).toBe('');
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		expect(ptr(el, 'pointermove', 150, 50, { type: 'mouse' }).defaultPrevented).toBe(false);
	});

	it('attaching one input to a second element warns in dev and detaches the first', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const taps: string[] = [];
		const input = controls({ tap: () => taps.push('t') });
		const a = document.createElement('div');
		const b = document.createElement('div');
		document.body.append(a, b);
		input.attach(a);
		input.attach(b);
		expect(warn).toHaveBeenCalledTimes(1);
		ptr(a, 'pointerdown', 0, 0);
		ptr(a, 'pointerup', 0, 0);
		expect(taps).toEqual([]);
		a.remove();
		b.remove();
	});
});

describe('dev warnings', () => {
	const warned = (opts: ControlsOptions) => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		warn.mockClear();
		const input = controls(opts);
		const el = document.createElement('div');
		document.body.append(el);
		const off = input.attach(el);
		off();
		input.attach(el)();
		el.remove();
		return warn.mock.calls.map((c) => String(c[0]));
	};

	it('zoom without zoom-in/zoom-out warns once and names them and WCAG 2.5.1', () => {
		const msgs = warned({ zoom: true });
		expect(msgs).toHaveLength(1);
		expect(msgs[0]).toContain('zoom-in');
		expect(msgs[0]).toContain('zoom-out');
		expect(msgs[0]).toContain('2.5.1');
	});

	it('rotate, tilt and altdrag each name their missing actions', () => {
		expect(warned({ rotate: true })[0]).toContain('rotate-left');
		expect(warned({ tilt: true })[0]).toContain('tilt-up');
		const alt = warned({ altdrag: true })[0];
		expect(alt).toContain('rotate-left');
		expect(alt).toContain('tilt-down');
	});

	it('does not warn when the actions are mapped', () => {
		expect(
			warned({
				zoom: true,
				rotate: true,
				tilt: true,
				altdrag: true,
				keys: {
					Equal: 'zoom-in',
					Minus: 'zoom-out',
					KeyQ: 'rotate-left',
					KeyE: 'rotate-right',
					KeyR: 'tilt-up',
					KeyF: 'tilt-down'
				}
			})
		).toEqual([]);
	});
});

describe('stale and detached state', () => {
	it('a mouse press released outside the element does not block the next press', () => {
		const { log, opts } = logger(['press', 'tap', 'cancel']);
		const { el, input } = mount(opts);
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		ptr(el, 'pointermove', 400, 50, { type: 'mouse' });
		document.body.dispatchEvent(
			new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', bubbles: true })
		);
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse' });
		expect(log.filter((l) => l.startsWith('press'))).toHaveLength(2);
		expect(endings(log)).toEqual(['cancel']); // the abandoned press, closed out
		ptr(el, 'pointerup', 100, 50, { type: 'mouse' });
		expect(endings(log)).toEqual(['cancel', 'tap']);
		expect(input.pointer.down).toBe(false);
	});

	it('right-drag with no altdrag enabled does nothing', () => {
		const log: string[] = [];
		const { el } = mount({ context: () => log.push('context'), tap: () => log.push('tap') });
		ptr(el, 'pointerdown', 100, 50, { type: 'mouse', button: 2 });
		ptr(el, 'pointermove', 160, 50, { type: 'mouse' });
		ptr(el, 'pointerup', 160, 50, { type: 'mouse', button: 2 });
		expect(log).toEqual([]);
	});

	it('detach mid-drag releases capture, clears timers and removes the added tabindex', () => {
		vi.useFakeTimers();
		const { log, opts } = logger(['longpress', 'press', 'tap']);
		const { el, off } = mount({
			...opts,
			drag: true,
			doubletap: true,
			keys: { KeyA: 'left' },
			keyTarget: 'element'
		});
		const release = vi.spyOn(el, 'releasePointerCapture');
		expect(el.getAttribute('tabindex')).toBe('0');
		// A pending double-tap timer and a long-press timer, then a drag.
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointerup', 100, 50);
		ptr(el, 'pointerdown', 100, 50);
		ptr(el, 'pointermove', 160, 50);
		off();
		expect(release).toHaveBeenCalled();
		expect(el.hasAttribute('tabindex')).toBe(false);
		const before = log.length;
		vi.advanceTimersByTime(1000);
		// No timer survives detach: no late tap, no long-press.
		expect(log.slice(before)).toEqual([]);
	});

	it('a second finger joining a drag ends it with the release velocity', async () => {
		const ends: number[][] = [];
		const { el } = mount({
			drag: true,
			zoom: true,
			dragend: (_x, _y, vx, vy) => ends.push([vx, vy])
		});
		ptr(el, 'pointerdown', 20, 50);
		await new Promise((r) => setTimeout(r, 10));
		ptr(el, 'pointermove', 60, 50);
		await new Promise((r) => setTimeout(r, 10));
		ptr(el, 'pointermove', 100, 50);
		ptr(el, 'pointerdown', 150, 50, { id: 2 });
		expect(ends).toHaveLength(1);
		expect(ends[0][0]).toBeGreaterThan(0);
	});

	it('a wheel with a dominant deltaX and only zoom enabled is not a pan or a zoom', () => {
		const zooms: number[] = [];
		const { el } = mount({ zoom: (f) => zooms.push(f) });
		const e = wheel(el, { deltaX: 80, deltaY: 10 });
		expect(zooms).toEqual([]);
		expect(e.defaultPrevented).toBe(false);
	});

	it('keyTarget element keeps held actions while focus moves between children', () => {
		const calls: [string, boolean][] = [];
		const { el } = mount({
			keys: { KeyA: 'left' },
			keyTarget: 'element',
			action: (n, d) => calls.push([n, d])
		});
		const a = document.createElement('button');
		const b = document.createElement('button');
		el.append(a, b);
		key('keydown', 'KeyA', {}, a);
		a.dispatchEvent(new FocusEvent('focusout', { relatedTarget: b, bubbles: true }));
		expect(calls).toEqual([['left', true]]);
		a.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null, bubbles: true }));
		expect(calls.at(-1)).toEqual(['left', false]);
	});
});
