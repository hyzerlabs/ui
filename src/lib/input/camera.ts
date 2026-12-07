/**
 * Shared camera code for `camera2d` and `camera3d`: options, the animation
 * driver, and the default gesture mapping. Plain JS, no DOM at module scope.
 */
import { DEV } from 'esm-env';
import type { ControlsOptions, Frame } from './controls.js';

export interface CameraBounds {
	/** Lowest `[x, y]` the view's target may reach (`[x, z]` in 3D). */
	min: [number, number];
	/** Highest `[x, y]` the view's target may reach. */
	max: [number, number];
}

export interface CameraOptions {
	/** Smallest zoom. Default 0.25. */
	zoomMin?: number;
	/** Largest zoom. Default 4. */
	zoomMax?: number;
	/** When zoom reaches `zoomMin`, snap the view back to home. Default false. */
	snapHome?: boolean;
	/** Ground rectangle the target is clamped to when panning. Unbounded by default. */
	bounds?: CameraBounds;
	/** Let a one-finger or left-button drag pan the view. Default true. */
	dragPan?: boolean;
	/** Factor for `zoom-in` / `zoom-out`. Default 1.25. */
	zoomStep?: number;
	/** Fraction of the view for `pan-*`. Default 0.1. */
	panStep?: number;
	/** Map double-tap to `recenter()` (default true). Turn off to avoid the 300 ms tap delay it causes. */
	doubletapRecenter?: boolean;
	/** Called after any change, for apps that draw on demand. */
	onchange?: () => void;
}

/** The members `camera2d` and `camera3d` share. Positions are helper coordinates (0 to 1, `y` down). */
export interface Camera {
	/** Element size in CSS px. Call on mount and resize. */
	viewport(width: number, height: number): void;
	/** The ground point under a viewport point, or `null` if the ray misses the ground. */
	groundAt(x: number, y: number): number[] | null;
	/** Zoom by `factor`, keeping the ground point under `(x, y)` where it is. */
	zoomToward(factor: number, x: number, y: number): void;
	/** Current zoom (1 is the home view). Setting it zooms around the view's centre. */
	zoom: number;
	/** The ground point under `from` ends up under `to`. */
	pan(from: [number, number], to: [number, number]): void;
	/** Target back to home, zoom kept. Eased. */
	recenter(): void;
	/** Target and zoom back to home. Eased. */
	home(): void;
	/** `controls()` options that apply the default gesture mapping. */
	controls(extra?: ControlsOptions): ControlsOptions;
	/** Apply a `take()` frame with the same mapping. */
	apply(frame: Frame): void;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const EASE_MS = 250;

const reducedMotion = () =>
	typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Eases a numeric state vector to a target over 250 ms, or jumps under reduced motion. */
export function createAnimator(
	get: () => number[],
	set: (v: number[]) => void,
	changed: () => void
) {
	let id = 0;
	const cancel = () => {
		if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
		id = 0;
	};
	const to = (target: number[]) => {
		cancel();
		if (reducedMotion() || typeof requestAnimationFrame !== 'function') {
			set(target);
			changed();
			return;
		}
		const from = get();
		const t0 = performance.now();
		const step = (now: number) => {
			const p = clamp((now - t0) / EASE_MS, 0, 1);
			const e = 1 - (1 - p) ** 3;
			set(from.map((a, i) => a + (target[i] - a) * e));
			changed();
			id = p < 1 ? requestAnimationFrame(step) : 0;
		};
		id = requestAnimationFrame(step);
	};
	return { to, cancel };
}

/** What a camera exposes to the shared mapping. */
export interface MappingTarget {
	zoomToward(factor: number, x: number, y: number): void;
	pan(from: [number, number], to: [number, number]): void;
	recenter(): void;
	home(): void;
	/** 3D only. */
	orbit?(dYaw: number, dPitch: number): void;
}

const ORBIT_STEP = Math.PI / 12;

type Steps = { zoomStep: number; panStep: number; doubletapRecenter: boolean };

/** Runs a standard action name (`zoom-in`, `pan-left`, `home`, ...) on a camera. */
function makeAction(cam: MappingTarget, opts: Steps) {
	const orbit = cam.orbit?.bind(cam);
	const half: [number, number] = [0.5, 0.5];
	const step = (dx: number, dy: number) =>
		cam.pan(half, [0.5 + dx * opts.panStep, 0.5 + dy * opts.panStep]);
	return (name: string) => {
		if (name === 'zoom-in') cam.zoomToward(opts.zoomStep, 0.5, 0.5);
		else if (name === 'zoom-out') cam.zoomToward(1 / opts.zoomStep, 0.5, 0.5);
		else if (name === 'pan-left') step(1, 0);
		else if (name === 'pan-right') step(-1, 0);
		else if (name === 'pan-up') step(0, 1);
		else if (name === 'pan-down') step(0, -1);
		else if (name === 'home') cam.home();
		else if (orbit && name === 'rotate-left') orbit(-ORBIT_STEP, 0);
		else if (orbit && name === 'rotate-right') orbit(ORBIT_STEP, 0);
		else if (orbit && name === 'tilt-up') orbit(0, -ORBIT_STEP);
		else if (orbit && name === 'tilt-down') orbit(0, ORBIT_STEP);
	};
}

export function mapControls(
	cam: MappingTarget,
	opts: Steps & { dragPan: boolean },
	extra: ControlsOptions
): ControlsOptions {
	const act = makeAction(cam, opts);
	const orbit = cam.orbit?.bind(cam);
	const keys = extra.keys ?? {};
	if (DEV && opts.dragPan && !Object.values(keys).some((a) => a.startsWith('pan-'))) {
		console.warn(
			'[hyzer-ui] camera.controls: dragPan is on but keys has no "pan-left", "pan-right", "pan-up" or "pan-down" action. ' +
				'Dragging needs a single-pointer, non-drag alternative (WCAG 2.5.7); map keys to the pan actions and add on-screen buttons.'
		);
	}
	// The camera's handler runs first, then the app's own.
	const wrap =
		<A extends unknown[]>(mine: (...a: A) => void, theirs: unknown) =>
		(...a: A) => {
			mine(...a);
			if (typeof theirs === 'function') (theirs as (...a: A) => void)(...a);
		};

	const out: ControlsOptions = { ...extra };
	if (opts.dragPan) {
		out.drag = wrap(
			(dx: number, dy: number, x: number, y: number) => cam.pan([x - dx, y - dy], [x, y]),
			extra.drag
		);
	}
	out.pan = wrap(
		(dx: number, dy: number, x: number, y: number) => cam.pan([x - dx, y - dy], [x, y]),
		extra.pan
	);
	out.zoom = wrap((f: number, x: number, y: number) => cam.zoomToward(f, x, y), extra.zoom);
	if (opts.doubletapRecenter) out.doubletap = wrap(() => cam.recenter(), extra.doubletap);
	if (orbit) {
		out.rotate = wrap((r: number) => orbit(r, 0), extra.rotate);
		out.tilt = wrap((dy: number) => orbit(0, dy * (Math.PI / 2)), extra.tilt);
		out.altdrag = wrap(
			(dx: number, dy: number) => orbit(dx * Math.PI, dy * (Math.PI / 2)),
			extra.altdrag
		);
	}
	out.action = wrap((name: string, down: boolean) => {
		if (down) act(name);
	}, extra.action);
	return out;
}

export function applyFrame(cam: MappingTarget, opts: Steps & { dragPan: boolean }, frame: Frame) {
	const act = makeAction(cam, opts);
	const half: [number, number] = [0.5, 0.5];
	const move = (dx: number, dy: number) => {
		if (dx || dy) cam.pan(half, [0.5 + dx, 0.5 + dy]);
	};
	if (opts.dragPan) move(frame.dx, frame.dy);
	move(frame.panX, frame.panY);
	if (frame.zoom !== 1) cam.zoomToward(frame.zoom, frame.zoomX, frame.zoomY);
	if (cam.orbit) {
		if (frame.rotate) cam.orbit(frame.rotate, 0);
		if (frame.tilt) cam.orbit(0, frame.tilt * (Math.PI / 2));
		if (frame.altDx || frame.altDy) cam.orbit(frame.altDx * Math.PI, frame.altDy * (Math.PI / 2));
	}
	if (opts.doubletapRecenter && frame.doubletaps.length) cam.recenter();
	frame.pressed.forEach(act);
}
