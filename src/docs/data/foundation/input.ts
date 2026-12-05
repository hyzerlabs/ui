/** `@hyzer-labs/ui/input` records. */
import type { FoundationEntry, FoundationModule } from '../types.js';
import type { PropRow } from '../../PropsTable.svelte';

const route = '/docs/foundation/input';

const pos = '(x: number, y: number) => void';
const move = '(dx: number, dy: number, x: number, y: number) => void';

const cameraOptionRows: PropRow[] = [
	{ name: 'zoomMin', type: 'number', default: '0.25', note: 'Smallest zoom.' },
	{ name: 'zoomMax', type: 'number', default: '4', note: 'Largest zoom.' },
	{
		name: 'snapHome',
		type: 'boolean',
		default: 'false',
		note: 'When zoom reaches zoomMin, snap the view back to home.'
	},
	{
		name: 'bounds',
		type: 'CameraBounds',
		default: '—',
		note: 'Ground rectangle the target is clamped to when panning, as { min: [x, y], max: [x, y] }. In 3D the pair is [x, z]. Unbounded by default.'
	},
	{
		name: 'dragPan',
		type: 'boolean',
		default: 'true',
		note: 'Let a one-finger or left-button drag pan the view.'
	},
	{
		name: 'zoomStep',
		type: 'number',
		default: '1.25',
		note: 'Factor for the zoom-in and zoom-out actions.'
	},
	{
		name: 'panStep',
		type: 'number',
		default: '0.1',
		note: 'Fraction of the view moved by the pan-* actions.'
	},
	{
		name: 'doubletapRecenter',
		type: 'boolean',
		default: 'true',
		note: 'Maps double-tap to recenter(). Taps then wait 300 ms to see whether a second one follows, so turn it off if you commit on tap and do not need the gesture.'
	},
	{
		name: 'onchange',
		type: '() => void',
		default: '—',
		note: 'Called after any change, for apps that draw on demand.'
	}
];

const cameraMembers: PropRow[] = [
	{
		name: 'viewport',
		type: '(width: number, height: number) => void',
		default: '—',
		note: 'Tell the camera the element size in CSS px. Call on mount and on resize.'
	},
	{
		name: 'groundAt',
		type: '(x: number, y: number) => number[] | null',
		default: '—',
		note: 'The ground point under a viewport point, or null if the ray misses the ground. Camera2D and Camera3D narrow this type.'
	},
	{
		name: 'zoomToward',
		type: '(factor: number, x: number, y: number) => void',
		default: '—',
		note: 'Zoom by a factor, keeping the ground point under (x, y) in place.'
	},
	{
		name: 'zoom',
		type: 'number',
		default: '—',
		note: 'Current zoom, where 1 is the home view. Setting it zooms around the center.'
	},
	{
		name: 'pan',
		type: '(from: [number, number], to: [number, number]) => void',
		default: '—',
		note: 'The ground point under from ends up under to.'
	},
	{
		name: 'recenter',
		type: '() => void',
		default: '—',
		note: 'Eases the target back to home and keeps the zoom.'
	},
	{
		name: 'home',
		type: '() => void',
		default: '—',
		note: 'Eases the target and the zoom back to home.'
	},
	{
		name: 'controls',
		type: '(extra?: ControlsOptions) => ControlsOptions',
		default: '—',
		note: "Returns options for controls() that apply the camera's default gesture mapping. Handlers you pass in extra run after the camera's."
	},
	{
		name: 'apply',
		type: '(frame: Frame) => void',
		default: '—',
		note: 'Applies a take() frame with the same mapping.'
	}
];

const cameraTypes = [
	{ name: 'CameraOptions', props: cameraOptionRows },
	{
		name: 'CameraBounds',
		props: [
			{
				name: 'min',
				type: '[number, number]',
				default: '—',
				note: 'Lowest [x, y] the target may reach.'
			},
			{
				name: 'max',
				type: '[number, number]',
				default: '—',
				note: 'Highest [x, y] the target may reach.'
			}
		]
	},
	{ name: 'Camera', props: cameraMembers }
];

const camera = (e: Omit<FoundationEntry, 'kind' | 'route'>): FoundationEntry => ({
	kind: 'function',
	route,
	...e
});

export const inputModule: FoundationModule = {
	subpath: '@hyzer-labs/ui/input',
	summary:
		'One input vocabulary for pointer, touch, pen and keyboard, and two cameras that turn those events into a view. Positions run from 0 to 1 across the element, with y pointing down. Everything is safe to import on the server.',
	entries: [
		{
			name: 'controls',
			kind: 'function',
			route,
			signature: 'controls(options?: ControlsOptions): Input',
			summary:
				'Listens to pointer, touch, pen, wheel and keys on one element and reports plain numbers, by callback or by polling take() once per frame. Every press ends with exactly one of tap, dragend, altdragend or cancel. Attach it with {@attach input.attach}.',
			params: [{ name: 'options', type: 'ControlsOptions', default: '{}' }],
			types: [
				{
					name: 'ControlsOptions',
					props: [
						{
							name: 'press',
							type: pos,
							default: '—',
							note: 'A contact starts. Use it only for things a release can undo, such as a highlight. Commit on tap.'
						},
						{
							name: 'tap',
							type: pos,
							default: '—',
							note: 'The contact lifted without moving past the threshold.'
						},
						{
							name: 'doubletap',
							type: `(${pos}) | true`,
							default: '—',
							note: 'A callback, or true to poll doubletaps. Opting in delays each tap by 300 ms while it waits for a second one.'
						},
						{
							name: 'longpress',
							type: pos,
							default: '—',
							note: 'The contact stayed down for 500 ms without moving past the threshold.'
						},
						{
							name: 'context',
							type: pos,
							default: '—',
							note: 'A right-click, or a long press on touch and pen.'
						},
						{
							name: 'cancel',
							type: pos,
							default: '—',
							note: 'The press ended without a tap or drag end, for example when the browser takes the gesture to scroll.'
						},
						{
							name: 'dragstart',
							type: pos,
							default: '—',
							note: 'A drag began, at the point where the press started.'
						},
						{
							name: 'drag',
							type: `(${move}) | true`,
							default: '—',
							note: 'Movement during a drag, as a delta and the current position. true enables it for polling.'
						},
						{
							name: 'dragend',
							type: '(x: number, y: number, vx: number, vy: number) => void',
							default: '—',
							note: 'The drag ended, with the release velocity.'
						},
						{
							name: 'altdragstart',
							type: pos,
							default: '—',
							note: 'A right-button drag or a Shift drag began.'
						},
						{
							name: 'altdrag',
							type: `(${move}) | true`,
							default: '—',
							note: 'Movement during an alternate drag.'
						},
						{
							name: 'altdragend',
							type: '(x: number, y: number, vx: number, vy: number) => void',
							default: '—',
							note: 'The alternate drag ended, with the release velocity.'
						},
						{
							name: 'pan',
							type: `(${move}) | true`,
							default: '—',
							note: 'Two-finger or wheel panning.'
						},
						{
							name: 'zoom',
							type: '((factor: number, x: number, y: number) => void) | true',
							default: '—',
							note: 'Pinch or wheel. The factor is multiplicative per event.'
						},
						{
							name: 'rotate',
							type: '((radians: number, x: number, y: number) => void) | true',
							default: '—',
							note: 'Two-finger twist. Positive is clockwise on screen.'
						},
						{
							name: 'tilt',
							type: '((dy: number, x: number, y: number) => void) | true',
							default: '—',
							note: 'Two fingers moving up or down together.'
						},
						{
							name: 'pointer',
							type: '(x: number, y: number, over: boolean) => void',
							default: '—',
							note: 'The pointer moved over, or left, the element.'
						},
						{
							name: 'action',
							type: '(name: string, down: boolean) => void',
							default: '—',
							note: 'A mapped key went down or up. Down fires once per press, not on key repeat.'
						},
						{
							name: 'threshold',
							type: 'number | { touch?: number; mouse?: number }',
							default: '{ touch: 10, mouse: 6 }',
							note: 'CSS px a press may move and still count as a tap. mouse also covers pen.'
						},
						{
							name: 'axis',
							type: "'x' | 'y'",
							default: '—',
							note: 'Limits dragging to one axis so the browser can still scroll the other.'
						},
						{
							name: 'wheel',
							type: "'zoom' | 'pan'",
							default: "'zoom'",
							note: 'What the wheel does. Shift and horizontal wheel always pan, and Ctrl plus wheel always zooms.'
						},
						{
							name: 'wheelSpeed',
							type: 'number',
							default: '0.0015',
							note: 'Zoom sensitivity of the wheel.'
						},
						{
							name: 'keys',
							type: 'Record<string, string>',
							default: '{}',
							note: 'Maps a key to an action name. Physical key codes are checked first, then the typed key. Standard names: zoom-in, zoom-out, pan-left, pan-right, pan-up, pan-down, rotate-left, rotate-right, tilt-up, tilt-down and home. Keys are ignored while focus is in a text field or when Ctrl, Meta or Alt is held.'
						},
						{
							name: 'keyTarget',
							type: "'window' | 'element'",
							default: "'window'",
							note: 'Where key events are heard. With element, keys work only while focus is inside it, and tabindex="0" is added if the element has none.'
						},
						{
							name: 'pointerTypes',
							type: 'PointerKind[]',
							default: "['mouse', 'touch', 'pen']",
							note: "Which pointer kinds to respond to. PointerKind is 'mouse' | 'touch' | 'pen'."
						}
					]
				},
				{
					name: 'Input',
					props: [
						{
							name: 'attach',
							type: '(node: HTMLElement) => () => void',
							default: '—',
							note: 'The attachment: {@attach input.attach}.'
						},
						{
							name: 'pointer',
							type: '{ readonly x: number; readonly y: number; readonly over: boolean; readonly down: boolean }',
							default: '—',
							note: 'The live pointer state.'
						},
						{
							name: 'held',
							type: 'ReadonlySet<string>',
							default: '—',
							note: 'Actions currently held down.'
						},
						{ name: 'dragging', type: 'boolean', default: '—', note: 'A drag is running.' },
						{
							name: 'altdragging',
							type: 'boolean',
							default: '—',
							note: 'An alternate drag is running.'
						},
						{
							name: 'take',
							type: '() => Frame',
							default: '—',
							note: 'Returns everything since the last call, then resets. Call it once per frame.'
						}
					]
				},
				{
					name: 'Frame',
					props: [
						{
							name: 'dx',
							type: 'number',
							default: '—',
							note: 'Summed drag, as a fraction of the element.'
						},
						{ name: 'dy', type: 'number', default: '—' },
						{ name: 'altDx', type: 'number', default: '—', note: 'Summed alternate drag.' },
						{ name: 'altDy', type: 'number', default: '—' },
						{ name: 'panX', type: 'number', default: '—', note: 'Summed pan.' },
						{ name: 'panY', type: 'number', default: '—' },
						{ name: 'tilt', type: 'number', default: '—', note: 'Summed tilt.' },
						{
							name: 'zoom',
							type: 'number',
							default: '—',
							note: 'Product of every zoom factor. 1 means no zoom.'
						},
						{ name: 'rotate', type: 'number', default: '—', note: 'Summed rotation in radians.' },
						{
							name: 'zoomX',
							type: 'number',
							default: '—',
							note: 'Where the last zoom happened. 0.5 when there was none.'
						},
						{ name: 'zoomY', type: 'number', default: '—' },
						{
							name: 'presses',
							type: '[number, number][]',
							default: '—',
							note: 'Positions of presses.'
						},
						{ name: 'taps', type: '[number, number][]', default: '—', note: 'Positions of taps.' },
						{
							name: 'doubletaps',
							type: '[number, number][]',
							default: '—',
							note: 'Positions of double-taps.'
						},
						{
							name: 'contexts',
							type: '[number, number][]',
							default: '—',
							note: 'Positions of context clicks.'
						},
						{ name: 'pressed', type: 'Set<string>', default: '—', note: 'Actions that went down.' },
						{ name: 'released', type: 'Set<string>', default: '—', note: 'Actions that went up.' }
					]
				}
			]
		},
		camera({
			name: 'camera2d',
			signature: 'camera2d(options?: Camera2DOptions): Camera2D',
			summary:
				'A 2D camera over a canvas plane that handles pan, zoom toward the cursor and recentering, with no DOM access. Feed it from controls with camera.controls(), and draw with transform(). Screen position is (ground - target) * zoom + viewport / 2.',
			params: [{ name: 'options', type: 'Camera2DOptions', default: '{}' }],
			types: [
				{
					name: 'Camera2DOptions',
					props: [
						{
							name: '…CameraOptions',
							type: 'CameraOptions',
							default: '—',
							note: 'Every camera option applies.'
						},
						{
							name: 'home',
							type: '[number, number]',
							default: '[0, 0]',
							note: 'The ground point at the center of the view at zoom 1.'
						}
					]
				},
				...cameraTypes,
				{
					name: 'Camera2D',
					props: [
						{ name: '…Camera', type: 'Camera', default: '—', note: 'All the shared members.' },
						{
							name: 'groundAt',
							type: '(x: number, y: number) => [number, number]',
							default: '—',
							note: 'The ground point under a viewport point. Never null in 2D.'
						},
						{
							name: 'target',
							type: '() => [number, number]',
							default: '—',
							note: 'The ground point at the center of the view.'
						},
						{
							name: 'transform',
							type: '() => [number, number, number, number, number, number]',
							default: '—',
							note: '[a, b, c, d, e, f] in CSS px, for ctx.setTransform.'
						}
					]
				}
			]
		}),
		camera({
			name: 'camera3d',
			signature: 'camera3d(options?: Camera3DOptions): Camera3D',
			summary:
				'A perspective camera over the ground plane y = 0 (right-handed, y up). It outputs numbers only: eye, target, up and fov for your renderer. It adds orbit and tilt, and zooming moves the eye toward the point under the cursor.',
			params: [{ name: 'options', type: 'Camera3DOptions', default: '{}' }],
			types: [
				{
					name: 'Camera3DOptions',
					props: [
						{
							name: '…CameraOptions',
							type: 'CameraOptions',
							default: '—',
							note: 'Every camera option applies.'
						},
						{
							name: 'home',
							type: '{ target?: [number, number]; distance?: number; yaw?: number; pitch?: number }',
							default: '{ target: [0, 0], distance: 10, yaw: 0, pitch: 45 }',
							note: 'The home view. target is the ground [x, z] at the center, distance is the eye distance from it, and yaw and pitch are in degrees.'
						},
						{
							name: 'fov',
							type: 'number',
							default: '45',
							note: 'Vertical field of view in degrees.'
						},
						{
							name: 'minPitch',
							type: 'number',
							default: '10',
							note: 'Lowest elevation in degrees.'
						},
						{
							name: 'maxPitch',
							type: 'number',
							default: '85',
							note: 'Highest elevation in degrees.'
						}
					]
				},
				...cameraTypes,
				{
					name: 'Camera3D',
					props: [
						{ name: '…Camera', type: 'Camera', default: '—', note: 'All the shared members.' },
						{
							name: 'groundAt',
							type: '(x: number, y: number) => [number, number] | null',
							default: '—',
							note: 'The ground [x, z] under a viewport point, or null above the horizon.'
						},
						{
							name: 'eye',
							type: '() => [number, number, number]',
							default: '—',
							note: 'Eye position [x, y, z].'
						},
						{
							name: 'target',
							type: '() => [number, number, number]',
							default: '—',
							note: 'The look-at point [x, 0, z].'
						},
						{ name: 'up', type: '[number, number, number]', default: '—', note: 'Read only.' },
						{
							name: 'fov',
							type: 'number',
							default: '—',
							note: 'Vertical field of view in degrees. Read only.'
						},
						{
							name: 'yaw',
							type: 'number',
							default: '—',
							note: 'Turn in radians. Positive turns the ground clockwise on screen.'
						},
						{
							name: 'pitch',
							type: 'number',
							default: '—',
							note: 'Elevation above the ground in radians.'
						},
						{
							name: 'orbit',
							type: '(dYaw: number, dPitch: number) => void',
							default: '—',
							note: 'Turns around the target. Pitch is clamped to minPitch and maxPitch.'
						},
						{
							name: 'screenAt',
							type: '(p: [number, number, number]) => [number, number] | null',
							default: '—',
							note: 'The viewport point for a world point, or null behind the camera. Useful for labels.'
						}
					]
				}
			]
		})
	]
};
