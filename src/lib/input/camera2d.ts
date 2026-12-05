import {
	applyFrame,
	clamp,
	createAnimator,
	mapControls,
	type Camera,
	type CameraOptions
} from './camera.js';
import type { ControlsOptions, Frame } from './controls.js';

export interface Camera2DOptions extends CameraOptions {
	/** The ground point at the view's centre at zoom 1. Default `[0, 0]`. */
	home?: [number, number];
}

export interface Camera2D extends Camera {
	groundAt(x: number, y: number): [number, number];
	/** The ground point at the view's centre. */
	target(): [number, number];
	/** `[a, b, c, d, e, f]` in CSS px for `ctx.setTransform`. */
	transform(): [number, number, number, number, number, number];
}

/**
 * A 2D camera over a canvas plane. Ground units are canvas units; screen
 * position is `(ground - target) * zoom + viewport / 2`.
 */
export function camera2d(options: Camera2DOptions = {}): Camera2D {
	const zoomMin = options.zoomMin ?? 0.25;
	const zoomMax = options.zoomMax ?? 4;
	const home = options.home ?? [0, 0];
	const steps = {
		dragPan: options.dragPan ?? true,
		zoomStep: options.zoomStep ?? 1.25,
		panStep: options.panStep ?? 0.1,
		doubletapRecenter: options.doubletapRecenter ?? true
	};
	let w = 1;
	let h = 1;
	let tx = home[0];
	let ty = home[1];
	let z = clamp(1, zoomMin, zoomMax);
	const changed = () => options.onchange?.();
	const anim = createAnimator(
		() => [tx, ty, z],
		(v) => ([tx, ty, z] = v as [number, number, number]),
		changed
	);

	const clampTarget = () => {
		const b = options.bounds;
		if (!b) return;
		tx = clamp(tx, b.min[0], b.max[0]);
		ty = clamp(ty, b.min[1], b.max[1]);
	};
	const groundAt = (x: number, y: number): [number, number] => [
		tx + (x - 0.5) * (w / z),
		ty + (y - 0.5) * (h / z)
	];

	function setZoom(next: number, ax: number, ay: number) {
		anim.cancel();
		const nz = clamp(next, zoomMin, zoomMax);
		if (nz === z) return;
		const [gx, gy] = groundAt(ax, ay);
		z = nz;
		// Keep the ground point (gx, gy) under (ax, ay) at the new zoom.
		tx = gx - (ax - 0.5) * (w / z);
		ty = gy - (ay - 0.5) * (h / z);
		if (options.snapHome && z <= zoomMin) {
			tx = home[0];
			ty = home[1];
		}
		changed();
	}

	const self: Camera2D = {
		viewport(width, height) {
			w = width;
			h = height;
			changed();
		},
		groundAt,
		zoomToward: (factor, x, y) => setZoom(z * factor, x, y),
		get zoom() {
			return z;
		},
		set zoom(v: number) {
			setZoom(v, 0.5, 0.5);
		},
		pan(from, to) {
			anim.cancel();
			const a = groundAt(from[0], from[1]);
			const b = groundAt(to[0], to[1]);
			tx += a[0] - b[0];
			ty += a[1] - b[1];
			clampTarget();
			changed();
		},
		recenter: () => anim.to([home[0], home[1], z]),
		home: () => anim.to([home[0], home[1], clamp(1, zoomMin, zoomMax)]),
		target: () => [tx, ty],
		transform: () => [z, 0, 0, z, w / 2 - tx * z, h / 2 - ty * z],
		controls: (extra: ControlsOptions = {}) => mapControls(self, steps, extra),
		apply: (frame: Frame) => applyFrame(self, steps, frame)
	};
	return self;
}
