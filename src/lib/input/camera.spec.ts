import { afterEach, describe, expect, it, vi } from 'vitest';
import { camera2d, camera3d, controls } from './index.js';

afterEach(() => vi.restoreAllMocks());

// heffdotdev's cursor-anchored zoom, copied verbatim as the oracle.
type OracleCam = { panX: number; panY: number; zoom: number };
const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
function zoomAt(
	cam: OracleCam,
	mx: number,
	my: number,
	deltaY: number,
	w: number,
	h: number,
	zoomMin: number,
	zoomMax: number
): OracleCam {
	const relx = (mx - (w / 2 + cam.panX)) / cam.zoom;
	const rely = (my - (h / 2 + cam.panY)) / cam.zoom;
	const factor = Math.exp(-deltaY * 0.0015);
	const zoom = clampN(cam.zoom * factor, zoomMin, zoomMax);
	return { panX: mx - w / 2 - relx * zoom, panY: my - h / 2 - rely * zoom, zoom };
}

const close = (a: number[] | null, b: number[] | null) => {
	expect(a).not.toBeNull();
	expect(b).not.toBeNull();
	a!.forEach((v, i) => expect(v).toBeCloseTo(b![i], 6));
};

describe('camera2d', () => {
	it('zoomToward keeps the ground point under the cursor', () => {
		const cam = camera2d();
		cam.viewport(800, 600);
		cam.pan([0.5, 0.5], [0.3, 0.4]);
		const before = cam.groundAt(0.7, 0.2);
		cam.zoomToward(1.7, 0.7, 0.2);
		expect(cam.zoom).toBeCloseTo(1.7);
		close(cam.groundAt(0.7, 0.2), before);
	});

	it('clamps zoom to [zoomMin, zoomMax] and the point still holds up to the clamp', () => {
		const cam = camera2d({ zoomMin: 1, zoomMax: 3 });
		cam.viewport(800, 600);
		const before = cam.groundAt(0.2, 0.9);
		cam.zoomToward(10, 0.2, 0.9);
		expect(cam.zoom).toBe(3);
		close(cam.groundAt(0.2, 0.9), before);
	});

	it('setting zoom zooms around the centre', () => {
		const cam = camera2d();
		cam.viewport(800, 600);
		cam.pan([0.5, 0.5], [0.4, 0.4]);
		const centre = cam.groundAt(0.5, 0.5);
		cam.zoom = 2;
		expect(cam.zoom).toBe(2);
		close(cam.groundAt(0.5, 0.5), centre);
	});

	it('pan keeps the grabbed ground point under the cursor, and clamps with bounds', () => {
		const cam = camera2d({ bounds: { min: [-100, -100], max: [100, 100] } });
		cam.viewport(800, 600);
		const grabbed = cam.groundAt(0.5, 0.5);
		cam.pan([0.5, 0.5], [0.45, 0.55]);
		close(cam.groundAt(0.45, 0.55), grabbed);
		cam.pan([0.9, 0.5], [0, 0.5]);
		cam.pan([0.9, 0.5], [0, 0.5]);
		expect(cam.target()[0]).toBe(100);
	});

	it('snapHome lands exactly on home with no easing', () => {
		const cam = camera2d({ zoomMin: 1, zoomMax: 3, snapHome: true, home: [5, 6] });
		cam.viewport(800, 600);
		cam.zoomToward(2, 0.1, 0.1);
		expect(cam.target()).not.toEqual([5, 6]);
		cam.zoomToward(0.1, 0.9, 0.9);
		expect(cam.zoom).toBe(1);
		expect(cam.target()).toEqual([5, 6]);
	});

	it('recenter keeps zoom; home resets both (jumping when there is no animation frame)', () => {
		const cam = camera2d({ home: [1, 2] });
		cam.viewport(800, 600);
		cam.zoomToward(2, 0.2, 0.2);
		cam.recenter();
		expect(cam.target()).toEqual([1, 2]);
		expect(cam.zoom).toBe(2);
		cam.home();
		expect(cam.zoom).toBe(1);
	});

	it('transform() maps a ground point to its screen position', () => {
		const cam = camera2d();
		cam.viewport(800, 600);
		cam.zoomToward(2, 0.75, 0.25);
		const [a, , , d, e, f] = cam.transform();
		const g = cam.groundAt(0.75, 0.25);
		expect(a * g[0] + e).toBeCloseTo(0.75 * 800);
		expect(d * g[1] + f).toBeCloseTo(0.25 * 600);
	});

	it('wheel zoom matches heffdotdev zoomAt for a table of inputs', () => {
		const w = 800;
		const h = 600;
		const table: [number, number, number, number, number, number][] = [
			// mx, my, deltaY, start panX, start panY, start zoom
			[400, 300, -100, 0, 0, 1],
			[100, 500, -240, 30, -20, 1.5],
			[700, 50, 180, -60, 40, 2],
			[250, 250, -3000, 0, 0, 1],
			[600, 450, 3000, 10, 10, 0.5]
		];
		for (const [mx, my, dy, panX, panY, zoom] of table) {
			// The same starting view: scene origin at (w/2 + panX, h/2 + panY), so
			// the target is -pan / zoom. Panning from the centre by pan / size gets there.
			const cam = camera2d({ zoomMin: 0.25, zoomMax: 4 });
			cam.viewport(w, h);
			cam.zoom = zoom;
			cam.pan([0.5, 0.5], [0.5 + panX / w, 0.5 + panY / h]);
			const want = { panX, panY, zoom };
			const expected = zoomAt(want, mx, my, dy, w, h, 0.25, 4);
			(cam.controls().zoom as (f: number, x: number, y: number) => void)(
				Math.exp(-dy * 0.0015),
				mx / w,
				my / h
			);
			const [nx, ny] = cam.target();
			expect(cam.zoom).toBeCloseTo(expected.zoom, 9);
			expect(-nx * cam.zoom).toBeCloseTo(expected.panX, 6);
			expect(-ny * cam.zoom).toBeCloseTo(expected.panY, 6);
		}
	});

	it('controls() maps drag, zoom, doubletap and actions, then runs the app callbacks', () => {
		const cam = camera2d();
		cam.viewport(400, 400);
		const seen: string[] = [];
		const keys = { Equal: 'zoom-in', ArrowLeft: 'pan-left' };
		const opts = cam.controls({ keys, zoom: () => seen.push('app-zoom') });
		(opts.zoom as (f: number, x: number, y: number) => void)(2, 0.5, 0.5);
		expect(cam.zoom).toBe(2);
		expect(seen).toEqual(['app-zoom']);
		(opts.action as (n: string, d: boolean) => void)('zoom-in', true);
		expect(cam.zoom).toBeCloseTo(2.5);
		const x0 = cam.target()[0];
		(opts.drag as (...a: number[]) => void)(0.1, 0, 0.6, 0.5);
		expect(cam.target()[0]).toBeLessThan(x0);
		(opts.action as (n: string, d: boolean) => void)('home', true);
		expect(cam.zoom).toBe(1);
	});

	it('apply(frame) lands where the same events would', () => {
		const events = camera2d();
		events.viewport(400, 400);
		const o = events.controls();
		(o.drag as (...a: number[]) => void)(0.1, 0.05, 0.6, 0.55);
		(o.zoom as (...a: number[]) => void)(2, 0.25, 0.25);

		const polled = camera2d();
		polled.viewport(400, 400);
		const frame = controls({ zoom: true, drag: true }).take();
		Object.assign(frame, { dx: 0.1, dy: 0.05, zoom: 2, zoomX: 0.25, zoomY: 0.25 });
		polled.apply(frame);
		expect(polled.zoom).toBe(events.zoom);
		close(polled.target(), events.target());
	});

	it('doubletapRecenter: false leaves double-tap to the app and skips it in apply()', () => {
		const off = camera2d({ doubletapRecenter: false });
		off.viewport(400, 400);
		expect(off.controls().doubletap).toBeUndefined();
		const mine = () => {};
		expect(off.controls({ doubletap: mine }).doubletap).toBe(mine);
		off.pan([0.5, 0.5], [0.3, 0.5]);
		const frame = controls({ doubletap: true }).take();
		frame.doubletaps.push([0.5, 0.5]);
		off.apply(frame);
		expect(off.target()[0]).not.toBe(0);

		const on = camera2d();
		on.viewport(400, 400);
		on.pan([0.5, 0.5], [0.3, 0.5]);
		(on.controls().doubletap as () => void)();
		expect(on.target()).toEqual([0, 0]);
		on.pan([0.5, 0.5], [0.3, 0.5]);
		on.apply(frame);
		expect(on.target()).toEqual([0, 0]);
	});
});

describe('animated moves', () => {
	let queue: Map<number, FrameRequestCallback>;
	let next: number;
	const flush = (t: number) => {
		const cbs = [...queue.values()];
		queue.clear();
		cbs.forEach((cb) => cb(t));
	};
	const stub = (reduced: boolean) => {
		queue = new Map();
		next = 1;
		vi.spyOn(performance, 'now').mockReturnValue(0);
		vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
			queue.set(next, cb);
			return next++;
		});
		vi.stubGlobal('cancelAnimationFrame', (id: number) => queue.delete(id));
		vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
	};
	afterEach(() => vi.unstubAllGlobals());

	it('recenter eases over 250 ms and calls onchange each frame', () => {
		stub(false);
		const onchange = vi.fn();
		const cam = camera2d({ onchange });
		cam.viewport(400, 400);
		cam.pan([0.5, 0.5], [0.3, 0.5]); // target moves to x = 80
		const start = cam.target()[0];
		onchange.mockClear();
		cam.recenter();
		expect(cam.target()[0]).toBe(start); // nothing yet
		flush(125);
		const mid = cam.target()[0];
		expect(mid).toBeLessThan(start);
		expect(mid).toBeGreaterThan(0);
		flush(250);
		expect(cam.target()[0]).toBe(0);
		expect(onchange).toHaveBeenCalledTimes(2);
		expect(queue.size).toBe(0);
	});

	it('any input that moves the camera cancels a running animation', () => {
		stub(false);
		const cam = camera2d();
		cam.viewport(400, 400);
		cam.pan([0.5, 0.5], [0.3, 0.5]);
		cam.recenter();
		flush(100);
		cam.zoomToward(1.5, 0.5, 0.5);
		const x = cam.target()[0];
		expect(queue.size).toBe(0);
		flush(250);
		expect(cam.target()[0]).toBe(x);
	});

	it('reduced motion jumps', () => {
		stub(true);
		const cam = camera3d({ home: { distance: 10, yaw: 350 } });
		cam.viewport(400, 400);
		cam.orbit(3, 0.2);
		cam.home();
		expect(queue.size).toBe(0);
		close(cam.eye(), camera3d({ home: { distance: 10, yaw: 350 } }).eye());
	});

	it('3D home eases yaw the short way round', () => {
		stub(false);
		const cam = camera3d({ home: { distance: 10, yaw: 350 } });
		cam.viewport(400, 400);
		const home = cam.yaw;
		cam.orbit(2 * Math.PI - 0.3, 0); // nearly a full turn: 0.3 rad short of home
		cam.home();
		flush(125);
		// Straight interpolation would swing most of a turn back; the short way stays within 0.3 rad.
		expect(Math.cos(cam.yaw - home)).toBeGreaterThan(Math.cos(0.3) - 1e-6);
		flush(250);
		close(cam.eye(), camera3d({ home: { distance: 10, yaw: 350 } }).eye());
	});
});
describe('camera3d', () => {
	const make = (extra = {}) => {
		const cam = camera3d({ home: { distance: 20, pitch: 50, yaw: 20 }, ...extra });
		cam.viewport(800, 600);
		return cam;
	};

	it('eye, target and up describe the view; zoom is home distance over distance', () => {
		const cam = make();
		expect(cam.up).toEqual([0, 1, 0]);
		expect(cam.fov).toBe(45);
		const e = cam.eye();
		const t = cam.target();
		expect(Math.hypot(e[0] - t[0], e[1] - t[1], e[2] - t[2])).toBeCloseTo(20);
		expect(cam.zoom).toBe(1);
	});

	it('groundAt(0.5, 0.5) is the target; screenAt(groundAt(p)) round-trips', () => {
		const cam = make();
		close(cam.groundAt(0.5, 0.5), [cam.target()[0], cam.target()[2]]);
		for (const [x, y] of [
			[0.2, 0.7],
			[0.9, 0.55],
			[0.5, 0.95]
		]) {
			const g = cam.groundAt(x, y)!;
			close(cam.screenAt([g[0], 0, g[1]]), [x, y]);
		}
	});

	it('zoomToward keeps the ground point under the cursor', () => {
		const cam = make();
		const before = cam.groundAt(0.8, 0.7);
		cam.zoomToward(1.8, 0.8, 0.7);
		expect(cam.zoom).toBeCloseTo(1.8);
		close(cam.groundAt(0.8, 0.7), before);
		cam.zoomToward(100, 0.8, 0.7);
		expect(cam.zoom).toBe(4);
		close(cam.groundAt(0.8, 0.7), before);
	});

	it('pan keeps the grabbed point under the cursor, and clamps with bounds', () => {
		const cam = make();
		const g = cam.groundAt(0.6, 0.6)!;
		cam.pan([0.6, 0.6], [0.4, 0.5]);
		close(cam.groundAt(0.4, 0.5), g);
		const bounded = make({ bounds: { min: [-3, -3], max: [3, 3] } });
		for (let i = 0; i < 20; i++) bounded.pan([0.5, 0.5], [0.1, 0.9]);
		const t = bounded.target();
		expect(Math.abs(t[0])).toBeLessThanOrEqual(3);
		expect(Math.abs(t[2])).toBeLessThanOrEqual(3);
		expect(Math.abs(t[0]) === 3 || Math.abs(t[2]) === 3).toBe(true);
	});

	it('above the horizon groundAt is null, and zoomToward and pan do nothing there', () => {
		const cam = make({ home: { distance: 20, pitch: 10 } });
		expect(cam.groundAt(0.5, 0)).toBeNull();
		const eye = cam.eye();
		cam.zoomToward(2, 0.5, 0);
		cam.pan([0.5, 0], [0.5, 0.5]);
		expect(cam.eye()).toEqual(eye);
		expect(cam.zoom).toBe(1);
	});

	it('orbit turns around the target and clamps pitch to [minPitch, maxPitch]', () => {
		const cam = make();
		const t = cam.target();
		cam.orbit(0.5, 10);
		expect(cam.pitch).toBeCloseTo((85 * Math.PI) / 180);
		cam.orbit(0, -10);
		expect(cam.pitch).toBeCloseTo((10 * Math.PI) / 180);
		expect(cam.target()).toEqual(t);
		const e = cam.eye();
		expect(Math.hypot(e[0] - t[0], e[1], e[2] - t[2]) ** 2).toBeCloseTo(400);
	});

	it('positive yaw turns the ground clockwise on screen', () => {
		const cam = make({ home: { distance: 20, pitch: 60, yaw: 0 } });
		const g = [3, 0, 0] as [number, number, number]; // right of the target
		const before = cam.screenAt(g)!;
		cam.orbit(0.2, 0);
		const after = cam.screenAt(g)!;
		// A point right of centre moves down the screen when the ground turns clockwise.
		expect(after[1]).toBeGreaterThan(before[1]);
	});

	it('snapHome lands exactly on home', () => {
		const cam = make({ zoomMin: 1, zoomMax: 3, snapHome: true });
		const homeEye = cam.eye();
		cam.zoomToward(2, 0.2, 0.7);
		cam.zoomToward(0.1, 0.8, 0.3);
		expect(cam.zoom).toBe(1);
		close(cam.eye(), homeEye);
	});

	it('home() restores target, zoom, yaw and pitch; recenter keeps zoom', () => {
		const cam = make();
		const homeEye = cam.eye();
		cam.zoomToward(2, 0.2, 0.7);
		cam.pan([0.5, 0.5], [0.3, 0.6]);
		cam.orbit(0.4, 0.2);
		cam.home();
		close(cam.eye(), homeEye);
		cam.zoomToward(2, 0.5, 0.5);
		cam.pan([0.5, 0.5], [0.3, 0.6]);
		cam.recenter();
		expect(cam.zoom).toBeCloseTo(2);
		close(cam.target(), [0, 0, 0]);
	});

	it('controls() maps altdrag, rotate and tilt to orbit', () => {
		const cam = make();
		const o = cam.controls();
		const yaw = cam.yaw;
		(o.rotate as (r: number) => void)(0.3);
		expect(cam.yaw).toBeCloseTo(yaw + 0.3);
		const pitch = cam.pitch;
		(o.tilt as (dy: number) => void)(0.1); // a tenth of the height is 9 degrees
		expect(cam.pitch - pitch).toBeCloseTo((9 * Math.PI) / 180);
		(o.altdrag as (dx: number, dy: number) => void)(0.5, 0);
		expect(cam.yaw).toBeCloseTo(yaw + 0.3 + Math.PI / 2);
	});
});

describe('camera dev warning', () => {
	const warnings = (keys: Record<string, string>, dragPan?: boolean) => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		warn.mockClear();
		camera2d({ dragPan }).controls({ keys });
		return warn.mock.calls.map((c) => String(c[0]));
	};

	it('warns when dragPan is on and no pan-* action is mapped', () => {
		const msgs = warnings({ Equal: 'zoom-in' });
		expect(msgs).toHaveLength(1);
		expect(msgs[0]).toContain('pan-left');
		expect(msgs[0]).toContain('2.5.7');
	});

	it('is quiet when a pan action is mapped or dragPan is off', () => {
		expect(warnings({ ArrowLeft: 'pan-left' })).toEqual([]);
		expect(warnings({}, false)).toEqual([]);
	});
});

describe('SSR', () => {
	it('constructs and attaches as a no-op without a DOM', () => {
		const input = controls({ zoom: true });
		expect(typeof input.attach).toBe('function');
		expect(() => input.attach({} as HTMLElement)()).not.toThrow();
		expect(input.take().zoom).toBe(1);
		expect(camera2d().transform()).toHaveLength(6);
		expect(camera3d().eye()).toHaveLength(3);
	});
});
