/**
 * @hyzer-labs/ui/input.
 *
 * `controls`, one input vocabulary for pointer, touch, pen and keyboard
 * (press, tap, drag, pinch, wheel, named key actions), as a Svelte
 * attachment that hands the app plain numbers. `camera2d` and `camera3d`
 * are DOM-free cameras that turn those events into a view: pan, zoom toward
 * the cursor, orbit, recenter.
 *
 * Zero runtime dependencies. Every export is SSR-safe: importable on the
 * server, and no `window`, `document` or `matchMedia` at module scope.
 */

export { controls } from './controls.js';
export type { ControlsOptions, Frame, Input, PointerKind } from './controls.js';

export { camera2d } from './camera2d.js';
export type { Camera2D, Camera2DOptions } from './camera2d.js';

export { camera3d } from './camera3d.js';
export type { Camera3D, Camera3DOptions } from './camera3d.js';

export type { Camera, CameraBounds, CameraOptions } from './camera.js';
