import {
	applyFrame,
	clamp,
	createAnimator,
	mapControls,
	type Camera,
	type CameraOptions
} from './camera.js';
import type { ControlsOptions, Frame } from './controls.js';

type Vec3 = [number, number, number];

export interface Camera3DOptions extends CameraOptions {
	/** The home view. Angles are degrees. */
	home?: {
		/** Ground `[x, z]` at the view's centre. Default `[0, 0]`. */
		target?: [number, number];
		/** Eye distance from the target. Default 10. */
		distance?: number;
		/** Turn around the target. Default 0. */
		yaw?: number;
		/** Elevation above the ground. Default 45. */
		pitch?: number;
	};
	/** Vertical field of view in degrees. Default 45. */
	fov?: number;
	/** Lowest elevation in degrees. Default 10. */
	minPitch?: number;
	/** Highest elevation in degrees. Default 85. */
	maxPitch?: number;
}

export interface Camera3D extends Camera {
	/** The ground `[x, z]` under a viewport point, or `null` above the horizon. */
	groundAt(x: number, y: number): [number, number] | null;
	/** Eye position `[x, y, z]`. Right-handed, `y` up, ground at `y = 0`. */
	eye(): Vec3;
	/** The look-at point `[x, 0, z]`. */
	target(): Vec3;
	readonly up: Vec3;
	/** Vertical field of view in degrees. */
	readonly fov: number;
	/** Turn, in radians. Positive turns the ground clockwise on screen. */
	yaw: number;
	/** Elevation above the ground, in radians. */
	pitch: number;
	/** Turn around the target. `pitch` is clamped to `[minPitch, maxPitch]`. */
	orbit(dYaw: number, dPitch: number): void;
	/** Viewport point for a world point, or `null` behind the camera. */
	screenAt(p: Vec3): [number, number] | null;
}

const rad = (d: number) => (d * Math.PI) / 180;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A perspective camera over the ground plane `y = 0`. */
export function camera3d(options: Camera3DOptions = {}): Camera3D {
	const zoomMin = options.zoomMin ?? 0.25;
	const zoomMax = options.zoomMax ?? 4;
	const fov = options.fov ?? 45;
	const minPitch = rad(options.minPitch ?? 10);
	const maxPitch = rad(options.maxPitch ?? 85);
	const home = {
		target: options.home?.target ?? ([0, 0] as [number, number]),
		distance: options.home?.distance ?? 10,
		yaw: rad(options.home?.yaw ?? 0),
		pitch: clamp(rad(options.home?.pitch ?? 45), minPitch, maxPitch)
	};
	const steps = {
		dragPan: options.dragPan ?? true,
		zoomStep: options.zoomStep ?? 1.25,
		panStep: options.panStep ?? 0.1,
		doubletapRecenter: options.doubletapRecenter ?? true
	};
	const tanHalf = Math.tan(rad(fov) / 2);
	let aspect = 1;
	let tx = home.target[0];
	let tz = home.target[1];
	let d = home.distance;
	let yaw = home.yaw;
	let pitch = home.pitch;
	const changed = () => options.onchange?.();
	const anim = createAnimator(
		() => [tx, tz, d, yaw, pitch],
		(v) => ([tx, tz, d, yaw, pitch] = v as [number, number, number, number, number]),
		changed
	);

	const eye = (): Vec3 => [
		tx + d * Math.sin(yaw) * Math.cos(pitch),
		d * Math.sin(pitch),
		tz + d * Math.cos(yaw) * Math.cos(pitch)
	];
	const basis = () => {
		const f: Vec3 = [
			-Math.sin(yaw) * Math.cos(pitch),
			-Math.sin(pitch),
			-Math.cos(yaw) * Math.cos(pitch)
		];
		const r: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
		// up = right x forward
		const u: Vec3 = [
			r[1] * f[2] - r[2] * f[1],
			r[2] * f[0] - r[0] * f[2],
			r[0] * f[1] - r[1] * f[0]
		];
		return { f, r, u };
	};
	const groundAt = (x: number, y: number): [number, number] | null => {
		const { f, r, u } = basis();
		const sx = (2 * x - 1) * tanHalf * aspect;
		const sy = (1 - 2 * y) * tanHalf;
		const dir: Vec3 = [
			f[0] + r[0] * sx + u[0] * sy,
			f[1] + r[1] * sx + u[1] * sy,
			f[2] + r[2] * sx + u[2] * sy
		];
		if (dir[1] >= 0) return null;
		const e = eye();
		const t = -e[1] / dir[1];
		return [e[0] + t * dir[0], e[2] + t * dir[2]];
	};
	const clampTarget = () => {
		const b = options.bounds;
		if (!b) return;
		tx = clamp(tx, b.min[0], b.max[0]);
		tz = clamp(tz, b.min[1], b.max[1]);
	};
	// Ease yaw the short way round.
	const nearYaw = (to: number) => yaw + Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw));
	const zoomNow = () => home.distance / d;

	function setZoom(next: number, ax: number, ay: number) {
		anim.cancel();
		const g = ax === 0.5 && ay === 0.5 ? ([tx, tz] as [number, number]) : groundAt(ax, ay);
		if (!g) return;
		const nz = clamp(next, zoomMin, zoomMax);
		const k = nz / zoomNow();
		if (k === 1) return;
		// Move eye and target toward the ground point by k; the point stays put.
		tx = g[0] + (tx - g[0]) / k;
		tz = g[1] + (tz - g[1]) / k;
		d = home.distance / nz;
		if (options.snapHome && nz <= zoomMin) {
			tx = home.target[0];
			tz = home.target[1];
			yaw = home.yaw;
			pitch = home.pitch;
		}
		changed();
	}

	const self: Camera3D = {
		viewport(width, height) {
			aspect = height > 0 ? width / height : 1;
			changed();
		},
		groundAt,
		zoomToward: (factor, x, y) => setZoom(zoomNow() * factor, x, y),
		get zoom() {
			return zoomNow();
		},
		set zoom(v: number) {
			setZoom(v, 0.5, 0.5);
		},
		pan(from, to) {
			anim.cancel();
			const a = groundAt(from[0], from[1]);
			const b = groundAt(to[0], to[1]);
			if (!a || !b) return;
			tx += a[0] - b[0];
			tz += a[1] - b[1];
			clampTarget();
			changed();
		},
		recenter: () => anim.to([home.target[0], home.target[1], d, yaw, pitch]),
		home: () =>
			anim.to([home.target[0], home.target[1], home.distance, nearYaw(home.yaw), home.pitch]),
		eye,
		target: () => [tx, 0, tz],
		up: [0, 1, 0],
		fov,
		get yaw() {
			return yaw;
		},
		set yaw(v: number) {
			anim.cancel();
			yaw = v;
			changed();
		},
		get pitch() {
			return pitch;
		},
		set pitch(v: number) {
			anim.cancel();
			pitch = clamp(v, minPitch, maxPitch);
			changed();
		},
		orbit(dYaw, dPitch) {
			anim.cancel();
			yaw += dYaw;
			pitch = clamp(pitch + dPitch, minPitch, maxPitch);
			changed();
		},
		screenAt(p) {
			const { f, r, u } = basis();
			const e = eye();
			const v: Vec3 = [p[0] - e[0], p[1] - e[1], p[2] - e[2]];
			const depth = dot(v, f);
			if (depth <= 0) return null;
			const x = dot(v, r) / (depth * tanHalf * aspect);
			const y = dot(v, u) / (depth * tanHalf);
			return [(x + 1) / 2, (1 - y) / 2];
		},
		controls: (extra: ControlsOptions = {}) => mapControls(self, steps, extra),
		apply: (frame: Frame) => applyFrame(self, steps, frame)
	};
	return self;
}
