<script lang="ts">
	import { Alert, Button, CodeBlock } from '$lib';
	import { controls, camera2d, camera3d, type Camera, type Camera3D } from '$lib/input';
	import { resize } from '$lib/observers';
	import Example from '../../../../docs/Example.svelte';
	import DocIntro from '../../../../docs/DocIntro.svelte';
	import IconInfo from '$lib/icons/generated/info.svelte';
	import IconPlus from '$lib/icons/generated/plus.svelte';
	import IconMinus from '$lib/icons/generated/minus.svelte';
	import IconHome from '$lib/icons/generated/locate-fixed.svelte';
	import IconLeft from '$lib/icons/generated/arrow-left.svelte';
	import IconRight from '$lib/icons/generated/arrow-right.svelte';
	import IconUp from '$lib/icons/generated/arrow-up.svelte';
	import IconDown from '$lib/icons/generated/arrow-down.svelte';
	import IconRotateLeft from '$lib/icons/generated/rotate-ccw.svelte';
	import IconRotateRight from '$lib/icons/generated/rotate-cw.svelte';
	import IconTiltUp from '$lib/icons/generated/chevrons-up.svelte';
	import IconTiltDown from '$lib/icons/generated/chevrons-down.svelte';

	// -------------------------------------------------------------------------
	// Lifecycle: code only.
	// -------------------------------------------------------------------------
	const lifecycleCode = [
		"import { controls } from '@hyzer-labs/ui/input';",
		'',
		'const input = controls({',
		'\t// Instant, and always undoable: highlight, preview, pick a target.',
		'\tpress: (x, y) => showGhost(x, y),',
		'\t// The commit. Lifting without moving past the threshold.',
		'\ttap: (x, y) => place(x, y),',
		'\t// Anything the press showed goes away here.',
		'\tcancel: () => hideGhost(),',
		'\tdrag: (dx, dy) => scroll(dx, dy),',
		'\tdragend: (x, y, vx, vy) => fling(vx, vy)',
		'});',
		'',
		'<div role="group" aria-label="Game board" {@attach input.attach}>',
		'\t<canvas aria-hidden="true"></canvas>',
		'</div>'
	].join('\n');

	// -------------------------------------------------------------------------
	// Live 2D camera demo.
	// -------------------------------------------------------------------------
	let canvas = $state<HTMLCanvasElement | null>(null);

	const cam = camera2d({ onchange: () => draw() });

	// One step of a pan button: the same fraction of the view as the arrow keys.
	const nudge = (c: Camera, dx: number, dy: number) =>
		c.pan([0.5, 0.5], [0.5 + dx * 0.1, 0.5 + dy * 0.1]);

	// Size the canvas buffer for the screen and tell the camera the CSS size.
	const fit = (c: Camera) => (entry: ResizeObserverEntry) => {
		const el = entry.target as HTMLCanvasElement;
		const dpr = window.devicePixelRatio || 1;
		const { width, height } = entry.contentRect;
		el.width = Math.round(width * dpr);
		el.height = Math.round(height * dpr);
		c.viewport(width, height);
	};

	const canvasInput = controls(
		cam.controls({
			keyTarget: 'element',
			keys: {
				Equal: 'zoom-in',
				NumpadAdd: 'zoom-in',
				Minus: 'zoom-out',
				NumpadSubtract: 'zoom-out',
				ArrowLeft: 'pan-left',
				ArrowRight: 'pan-right',
				ArrowUp: 'pan-up',
				ArrowDown: 'pan-down',
				Digit0: 'home'
			}
		})
	);

	const MARKS: [number, number, string][] = [
		[0, 0, 'A'],
		[150, -100, 'B'],
		[-200, 80, 'C'],
		[260, 140, 'D']
	];

	function draw() {
		const el = canvas;
		const ctx = el?.getContext('2d');
		if (!el || !ctx) return;
		const dpr = window.devicePixelRatio || 1;
		const style = getComputedStyle(el);
		const ink = style.color;
		const accent = style.getPropertyValue('--hz-intent-primary').trim() || '#2563eb';
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, el.clientWidth, el.clientHeight);
		ctx.transform(...cam.transform());

		// Grid lines across whatever ground is in view.
		const [x0, y0] = cam.groundAt(0, 0);
		const [x1, y1] = cam.groundAt(1, 1);
		const step = 50;
		ctx.lineWidth = 1 / cam.zoom;
		ctx.strokeStyle = ink;
		ctx.globalAlpha = 0.15;
		ctx.beginPath();
		for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) {
			ctx.moveTo(x, y0);
			ctx.lineTo(x, y1);
		}
		for (let y = Math.floor(y0 / step) * step; y <= y1; y += step) {
			ctx.moveTo(x0, y);
			ctx.lineTo(x1, y);
		}
		ctx.stroke();
		ctx.globalAlpha = 1;

		for (const [x, y, label] of MARKS) {
			ctx.fillStyle = accent;
			ctx.fillRect(x - 20, y - 20, 40, 40);
			ctx.fillStyle = '#fff';
			ctx.font = 'bold 18px sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText(label, x, y);
		}
	}

	const cameraCode = [
		"import { controls, camera2d } from '@hyzer-labs/ui/input';",
		"import { resize } from '@hyzer-labs/ui/observers';",
		'',
		'const cam = camera2d({ onchange: draw });',
		'const input = controls(',
		'\tcam.controls({',
		"\t\tkeyTarget: 'element',",
		'\t\tkeys: {',
		"\t\t\tEqual: 'zoom-in',",
		"\t\t\tNumpadAdd: 'zoom-in',",
		"\t\t\tMinus: 'zoom-out',",
		"\t\t\tNumpadSubtract: 'zoom-out',",
		"\t\t\tArrowLeft: 'pan-left',",
		"\t\t\tArrowRight: 'pan-right',",
		"\t\t\tArrowUp: 'pan-up',",
		"\t\t\tArrowDown: 'pan-down',",
		"\t\t\tDigit0: 'home'",
		'\t\t}',
		'\t})',
		');',
		'',
		'function onResize(entry) {',
		'\tconst dpr = window.devicePixelRatio || 1;',
		'\tconst { width, height } = entry.contentRect;',
		'\tentry.target.width = Math.round(width * dpr);',
		'\tentry.target.height = Math.round(height * dpr);',
		'\tcam.viewport(width, height);',
		'}',
		'',
		'function draw() {',
		"\tconst ctx = canvas.getContext('2d');",
		'\tctx.setTransform(dpr, 0, 0, dpr, 0, 0);',
		'\tctx.clearRect(0, 0, width, height);',
		'\tctx.transform(...cam.transform());',
		'\t// ...draw in ground units',
		'}',
		'',
		'<!-- .map { position: relative } and .map-zoom, .map-pan { position: absolute } -->',
		'<div class="map">',
		'\t<div',
		'\t\trole="group"',
		'\t\taria-label="Pannable grid with four labeled squares"',
		'\t\taria-describedby="camera-help"',
		'\t\t{@attach input.attach}',
		'\t>',
		'\t\t<canvas aria-hidden="true" {@attach resize(onResize)}></canvas>',
		'\t</div>',
		'\t<!-- The buttons sit over the canvas but outside the controlled element, so pressing one never pans it. -->',
		'\t<div class="map-zoom" role="group" aria-label="Zoom">',
		'\t\t<Button ariaLabel="Zoom in" onclick={() => cam.zoomToward(1.25, 0.5, 0.5)}>…</Button>',
		'\t\t<Button ariaLabel="Zoom out" onclick={() => cam.zoomToward(1 / 1.25, 0.5, 0.5)}>…</Button>',
		'\t\t<Button ariaLabel="Reset view" onclick={() => cam.home()}>…</Button>',
		'\t</div>',
		'\t<div class="map-pan" role="group" aria-label="Pan">',
		'\t\t<Button ariaLabel="Pan up" onclick={() => cam.pan([0.5, 0.5], [0.5, 0.6])}>…</Button>',
		'\t\t<Button ariaLabel="Pan left" onclick={() => cam.pan([0.5, 0.5], [0.6, 0.5])}>…</Button>',
		'\t\t<Button ariaLabel="Pan right" onclick={() => cam.pan([0.5, 0.5], [0.4, 0.5])}>…</Button>',
		'\t\t<Button ariaLabel="Pan down" onclick={() => cam.pan([0.5, 0.5], [0.5, 0.4])}>…</Button>',
		'\t</div>',
		'</div>'
	].join('\n');

	// -------------------------------------------------------------------------
	// Live event log.
	// -------------------------------------------------------------------------
	const MERGED = ['drag', 'zoom', 'rotate'];
	let events = $state<string[]>([]);
	// Only the discrete events are announced, so a drag does not flood a screen reader.
	let latest = $state('');

	function log(name: string, ...args: (number | boolean | string)[]) {
		const text = `${name}(${args.map((a) => (typeof a === 'number' ? a.toFixed(2) : String(a))).join(', ')})`;
		const next = events.slice(0, 7);
		if (!MERGED.includes(name)) latest = text;
		// A drag is one line that updates, not a flood.
		if (MERGED.includes(name) && events[0]?.startsWith(`${name}(`)) {
			events = [text, ...events.slice(1, 8)];
		} else {
			events = [text, ...next];
		}
	}

	const logInput = controls({
		press: (x, y) => log('press', x, y),
		tap: (x, y) => log('tap', x, y),
		doubletap: (x, y) => log('doubletap', x, y),
		longpress: (x, y) => log('longpress', x, y),
		context: (x, y) => log('context', x, y),
		cancel: (x, y) => log('cancel', x, y),
		dragstart: (x, y) => log('dragstart', x, y),
		drag: (dx, dy) => log('drag', dx, dy),
		dragend: (x, y, vx, vy) => log('dragend', x, y, vx, vy),
		zoom: (factor) => log('zoom', factor),
		rotate: (radians) => log('rotate', radians),
		action: (name, down) => log('action', name, down),
		keyTarget: 'element',
		keys: {
			ArrowLeft: 'left',
			KeyA: 'left',
			Space: 'fire',
			Equal: 'zoom-in',
			Minus: 'zoom-out',
			BracketLeft: 'rotate-left',
			BracketRight: 'rotate-right'
		}
	});

	const logCode = [
		"import { controls } from '@hyzer-labs/ui/input';",
		'',
		'const input = controls({',
		"\tpress: (x, y) => log('press', x, y),",
		"\ttap: (x, y) => log('tap', x, y),",
		"\tdoubletap: (x, y) => log('doubletap', x, y),",
		"\tlongpress: (x, y) => log('longpress', x, y),",
		"\tcontext: (x, y) => log('context', x, y),",
		"\tcancel: (x, y) => log('cancel', x, y),",
		"\tdragstart: (x, y) => log('dragstart', x, y),",
		"\tdrag: (dx, dy) => log('drag', dx, dy),",
		"\tdragend: (x, y, vx, vy) => log('dragend', x, y, vx, vy),",
		"\tzoom: (factor) => log('zoom', factor),",
		"\trotate: (radians) => log('rotate', radians),",
		"\taction: (name, down) => log('action', name, down),",
		"\tkeyTarget: 'element',",
		'\tkeys: {',
		"\t\tArrowLeft: 'left',",
		"\t\tKeyA: 'left',",
		"\t\tSpace: 'fire',",
		"\t\tEqual: 'zoom-in',",
		"\t\tMinus: 'zoom-out',",
		"\t\tBracketLeft: 'rotate-left',",
		"\t\tBracketRight: 'rotate-right'",
		'\t}',
		'});',
		'',
		'<div',
		'\trole="group"',
		'\taria-label="Event pad. Tap, drag, or press keys to see the events."',
		'\taria-describedby="log-help"',
		'\t{@attach input.attach}',
		'>',
		'\tUse me',
		'</div>',
		'<!-- Announces each discrete event; drags are left out so they do not flood. -->',
		'<p class="sr-only" role="status">{latest}</p>'
	].join('\n');

	// -------------------------------------------------------------------------
	// Poll + 3D: code only.
	// -------------------------------------------------------------------------
	const pollCode = [
		"import { controls } from '@hyzer-labs/ui/input';",
		'',
		'const input = controls({',
		'\tdrag: true, // enable the gesture for polling only',
		'\tzoom: true,',
		'\tkeys: { ArrowLeft: "left", KeyA: "left", Space: "fire", Equal: "zoom-in", Minus: "zoom-out" }',
		'});',
		'',
		'function frame() {',
		'\t// Live state, read any time.',
		'\tif (input.held.has("left")) player.x -= SPEED;',
		'\tif (input.pointer.over) aimAt(input.pointer.x, input.pointer.y);',
		'',
		'\t// Everything since the last call, then reset. Once per frame.',
		'\tconst { dx, dy, zoom, taps, pressed } = input.take();',
		'\tview.pan(dx, dy);',
		'\tview.zoom(zoom);',
		'\tfor (const [x, y] of taps) place(x, y);',
		'\tif (pressed.has("fire")) shoot();',
		'',
		'\trequestAnimationFrame(frame);',
		'}'
	].join('\n');

	// -------------------------------------------------------------------------
	// Live 3D camera demo, drawn with a 2D canvas so it needs no 3D library.
	// -------------------------------------------------------------------------
	type Vec3 = [number, number, number];
	let canvas3d = $state<HTMLCanvasElement | null>(null);

	const cam3 = camera3d({
		home: { target: [0, 0], distance: 26, yaw: 30, pitch: 40 },
		zoomMin: 0.5,
		zoomMax: 3,
		bounds: { min: [-10, -10], max: [10, 10] },
		onchange: () => draw3d()
	});

	const input3d = controls(
		cam3.controls({
			keyTarget: 'element',
			keys: {
				Equal: 'zoom-in',
				NumpadAdd: 'zoom-in',
				Minus: 'zoom-out',
				NumpadSubtract: 'zoom-out',
				ArrowLeft: 'pan-left',
				ArrowRight: 'pan-right',
				ArrowUp: 'pan-up',
				ArrowDown: 'pan-down',
				BracketLeft: 'rotate-left',
				BracketRight: 'rotate-right',
				PageUp: 'tilt-up',
				PageDown: 'tilt-down',
				Digit0: 'home'
			}
		})
	);

	const TURN = Math.PI / 12; // 15 degrees, the same step as the keys
	const PILLARS: [number, number, number, string][] = [
		[0, 0, 4, 'A'],
		[6, -4, 2, 'B'],
		[-6, 3, 3, 'C'],
		[5, 6, 5, 'D']
	];

	function draw3d() {
		const el = canvas3d;
		const ctx = el?.getContext('2d');
		if (!el || !ctx) return;
		const dpr = window.devicePixelRatio || 1;
		const w = el.clientWidth;
		const h = el.clientHeight;
		const style = getComputedStyle(el);
		const accent = style.getPropertyValue('--hz-intent-primary').trim() || '#2563eb';
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, w, h);

		// screenAt returns null behind the camera, so draw each line in short pieces.
		// A line that passes behind the camera then loses only those pieces.
		const line = (a: Vec3, b: Vec3, pieces = 1) => {
			for (let i = 0; i < pieces; i++) {
				const t0 = i / pieces;
				const t1 = (i + 1) / pieces;
				const p = cam3.screenAt([
					a[0] + (b[0] - a[0]) * t0,
					a[1] + (b[1] - a[1]) * t0,
					a[2] + (b[2] - a[2]) * t0
				]);
				const q = cam3.screenAt([
					a[0] + (b[0] - a[0]) * t1,
					a[1] + (b[1] - a[1]) * t1,
					a[2] + (b[2] - a[2]) * t1
				]);
				if (!p || !q) continue;
				ctx.moveTo(p[0] * w, p[1] * h);
				ctx.lineTo(q[0] * w, q[1] * h);
			}
		};

		ctx.strokeStyle = style.color;
		ctx.lineWidth = 1;
		ctx.globalAlpha = 0.25;
		ctx.beginPath();
		for (let i = -10; i <= 10; i += 2) {
			line([i, 0, -10], [i, 0, 10], 10);
			line([-10, 0, i], [10, 0, i], 10);
		}
		ctx.stroke();
		ctx.globalAlpha = 1;

		ctx.strokeStyle = accent;
		ctx.lineWidth = 2;
		ctx.beginPath();
		for (const [x, z, height] of PILLARS) {
			const c = (dx: number, y: number, dz: number): Vec3 => [x + dx, y, z + dz];
			for (const [dx, dz] of [
				[-1, -1],
				[1, -1],
				[1, 1],
				[-1, 1]
			]) {
				line(c(dx, 0, dz), c(dx, height, dz));
			}
			for (const y of [0, height]) {
				line(c(-1, y, -1), c(1, y, -1));
				line(c(1, y, -1), c(1, y, 1));
				line(c(1, y, 1), c(-1, y, 1));
				line(c(-1, y, 1), c(-1, y, -1));
			}
		}
		ctx.stroke();

		// Draw each label where its world point lands on screen.
		ctx.fillStyle = style.color;
		ctx.font = 'bold 16px sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'bottom';
		for (const [x, z, height, label] of PILLARS) {
			const at = cam3.screenAt([x, height + 0.5, z]);
			if (at) ctx.fillText(label, at[0] * w, at[1] * h);
		}
	}

	const camera3dCode = [
		"import { controls, camera3d } from '@hyzer-labs/ui/input';",
		'',
		'const cam = camera3d({',
		'\thome: { target: [0, 0], distance: 26, yaw: 30, pitch: 40 },',
		'\tzoomMin: 0.5,',
		'\tzoomMax: 3,',
		'\t// Keep the view over the board.',
		'\tbounds: { min: [-10, -10], max: [10, 10] },',
		'\tonchange: draw',
		'});',
		'',
		'const input = controls(',
		'\tcam.controls({',
		"\t\tkeyTarget: 'element',",
		'\t\tkeys: {',
		"\t\t\tEqual: 'zoom-in',",
		"\t\t\tNumpadAdd: 'zoom-in',",
		"\t\t\tMinus: 'zoom-out',",
		"\t\t\tNumpadSubtract: 'zoom-out',",
		"\t\t\tArrowLeft: 'pan-left',",
		"\t\t\tArrowRight: 'pan-right',",
		"\t\t\tArrowUp: 'pan-up',",
		"\t\t\tArrowDown: 'pan-down',",
		"\t\t\tBracketLeft: 'rotate-left',",
		"\t\t\tBracketRight: 'rotate-right',",
		"\t\t\tPageUp: 'tilt-up',",
		"\t\t\tPageDown: 'tilt-down',",
		"\t\t\tDigit0: 'home'",
		'\t\t}',
		'\t})',
		');',
		'',
		'function draw() {',
		'\t// With a 3D library, hand it the numbers:',
		'\t// renderer.lookAt(cam.eye(), cam.target(), cam.up, cam.fov);',
		'',
		'\t// This demo projects each point itself with screenAt.',
		'\t// Use the same call to place labels over objects in the scene.',
		'\tconst at = cam.screenAt([x, y, z]); // [x, y] from 0 to 1, or null if the point is behind the camera',
		'}',
		'',
		'// Buttons sit over the canvas, as in the 2D demo.',
		'const TURN = Math.PI / 12; // 15 degrees, the same step as the keys',
		'<Button ariaLabel="Turn left" onclick={() => cam.orbit(-TURN, 0)}>…</Button>',
		'<Button ariaLabel="Turn right" onclick={() => cam.orbit(TURN, 0)}>…</Button>',
		'<Button ariaLabel="Tilt up" onclick={() => cam.orbit(0, -TURN)}>…</Button>',
		'<Button ariaLabel="Tilt down" onclick={() => cam.orbit(0, TURN)}>…</Button>'
	].join('\n');
</script>

<svelte:head>
	<title>Input — @hyzer-labs/ui</title>
</svelte:head>

<!-- A map-style view: the buttons sit over the canvas but outside the controlled
     element, so pressing one never pans or zooms by accident. -->
{#snippet mapView(
	c: Camera,
	attach: (node: HTMLElement) => () => void,
	bind: (el: HTMLCanvasElement) => void,
	label: string,
	help: string,
	/** Prefix for the button groups' names, so the two demos' groups differ. */
	view: string,
	/** A 3D camera also gets turn and tilt buttons. */
	turnable?: Camera3D
)}
	<div class="map">
		<div class="map-stage" role="group" aria-label={label} aria-describedby={help} {@attach attach}>
			<canvas
				class="map-canvas"
				aria-hidden="true"
				{@attach (el: HTMLCanvasElement) => bind(el)}
				{@attach resize(fit(c))}
			></canvas>
		</div>
		<div class="map-controls map-zoom" role="group" aria-label="{view} zoom">
			<Button
				size="sm"
				variant="ghost"
				ariaLabel="Zoom in"
				onclick={() => c.zoomToward(1.25, 0.5, 0.5)}
				>{#snippet iconStart()}<IconPlus />{/snippet}</Button
			>
			<Button
				size="sm"
				variant="ghost"
				ariaLabel="Zoom out"
				onclick={() => c.zoomToward(1 / 1.25, 0.5, 0.5)}
				>{#snippet iconStart()}<IconMinus />{/snippet}</Button
			>
			<Button size="sm" variant="ghost" ariaLabel="Reset view" onclick={() => c.home()}
				>{#snippet iconStart()}<IconHome />{/snippet}</Button
			>
		</div>
		<div class="map-controls map-pan" role="group" aria-label="{view} pan">
			<Button size="sm" variant="ghost" ariaLabel="Pan up" onclick={() => nudge(c, 0, 1)}
				>{#snippet iconStart()}<IconUp />{/snippet}</Button
			>
			<Button size="sm" variant="ghost" ariaLabel="Pan left" onclick={() => nudge(c, 1, 0)}
				>{#snippet iconStart()}<IconLeft />{/snippet}</Button
			>
			<Button size="sm" variant="ghost" ariaLabel="Pan right" onclick={() => nudge(c, -1, 0)}
				>{#snippet iconStart()}<IconRight />{/snippet}</Button
			>
			<Button size="sm" variant="ghost" ariaLabel="Pan down" onclick={() => nudge(c, 0, -1)}
				>{#snippet iconStart()}<IconDown />{/snippet}</Button
			>
		</div>
		{#if turnable}
			<div class="map-controls map-turn" role="group" aria-label="{view} turn and tilt">
				<Button
					size="sm"
					variant="ghost"
					ariaLabel="Turn left"
					onclick={() => turnable.orbit(-TURN, 0)}
					>{#snippet iconStart()}<IconRotateLeft />{/snippet}</Button
				>
				<Button
					size="sm"
					variant="ghost"
					ariaLabel="Turn right"
					onclick={() => turnable.orbit(TURN, 0)}
					>{#snippet iconStart()}<IconRotateRight />{/snippet}</Button
				>
				<Button
					size="sm"
					variant="ghost"
					ariaLabel="Tilt up"
					onclick={() => turnable.orbit(0, -TURN)}
					>{#snippet iconStart()}<IconTiltUp />{/snippet}</Button
				>
				<Button
					size="sm"
					variant="ghost"
					ariaLabel="Tilt down"
					onclick={() => turnable.orbit(0, TURN)}
					>{#snippet iconStart()}<IconTiltDown />{/snippet}</Button
				>
			</div>
		{/if}
	</div>
{/snippet}

<DocIntro>
	{#snippet lead()}
		<code>@hyzer-labs/ui/input</code> gives pointer, touch, pen and keyboard one vocabulary. The
		<code>controls</code> attachment tells a tap from a drag, treats pinch and wheel as zoom, maps
		keys to named actions, and hands your code plain numbers. <code>camera2d</code> and
		<code>camera3d</code> turn those events into a view you can pan, zoom, orbit and recenter. Use them
		on any page that hosts a game or an interactive canvas.
	{/snippet}
</DocIntro>

<section class="doc-section" aria-labelledby="lifecycle-heading">
	<h2 id="lifecycle-heading">Press, tap and drag</h2>
	<p>
		Every position is a number from 0 to 1 across the element, with the origin at the top left and
		<code>y</code> pointing down. Drag deltas use the same scale, so on a 480 by 640 element a
		<code>dx</code> of 0.1 is 48 px and a <code>dy</code> of 0.1 is 64 px. Zoom is a factor per event:
		above 1 zooms in, and you combine events by multiplying. Rotation is radians per event, clockwise
		on screen. Thresholds are in CSS pixels: 10 for touch and 6 for mouse and pen.
	</p>
	<p>
		<code>press</code> fires at once, so use it only for things a release can undo, such as a
		highlight or a preview. Commit on <code>tap</code>, which fires when the contact lifts without
		passing the threshold. If you commit on <code>press</code>, the first finger of a pinch can act
		by accident. You also lose the chance to change your mind by sliding off before you lift.
	</p>
	<p>
		Every press ends with exactly one of <code>tap</code>, <code>dragend</code>,
		<code>altdragend</code> or <code>cancel</code>, so you can always clear what the press showed. A
		second finger landing ends the press with <code>cancel</code>, or with <code>dragend</code> if a
		drag was running. If the browser takes the gesture to scroll the page, the press ends with
		<code>cancel</code>, even in the middle of a drag. After a drag, the helper swallows the next
		click the browser sends, so a link or button under the drag does not fire.
	</p>
	<CodeBlock code={lifecycleCode} />
	<p class="tab-note">
		<code>dragstart</code> reports where the press began. The first <code>drag</code> includes the
		movement that crossed the threshold, so no motion is lost.
		<code>dragend</code> carries the release velocity in position units per second. A right-button
		drag, or a Shift drag, reports as <code>altdrag</code> instead. A 3D camera uses it to orbit.
	</p>
</section>

<section class="doc-section" aria-labelledby="camera-heading">
	<h2 id="camera-heading">Add a camera to a canvas</h2>
	<p id="camera-help">
		<code>camera2d</code> holds the view state and does the maths. It never draws.
		<code>cam.controls()</code> returns options for <code>controls</code> that wire up the usual
		mapping: drag to pan, wheel or pinch to zoom toward the pointer, double-tap to recenter, and the
		standard key actions. Try it below: drag, scroll, pinch on a touch screen, or double-click.
		Click the canvas and use <kbd>+</kbd> and <kbd>-</kbd> to zoom, the arrow keys to pan, and
		<kbd>0</kbd> to reset.
	</p>
	<Example code={cameraCode}>
		{@render mapView(
			cam,
			canvasInput.attach,
			(el) => (canvas = el),
			'Pannable grid with four labeled squares',
			'camera-help',
			'2D'
		)}
	</Example>
	<p class="tab-note">
		The camera handles <code>doubletap</code> (to recenter), so taps wait 300 ms to see whether a
		second one follows. If your app commits on <code>tap</code> and does not need the recenter
		gesture, pass <code>doubletapRecenter: false</code> and the camera leaves
		<code>doubletap</code> alone.
		<code>zoomMin</code> and <code>zoomMax</code> default to 0.25 and 4. <code>bounds</code> keeps
		the view over a rectangle. <code>snapHome</code> returns the view to home when you zoom all the
		way out, which suits a board that already fits on screen. Pair it with
		<code>zoomMin: 1</code>, so the fully zoomed-out view is the home view.
		<code>dragPan: false</code> hands one-finger drag back to your app and keeps the two-finger pan and
		pinch.
	</p>
</section>

<section class="doc-section" aria-labelledby="events-heading">
	<h2 id="events-heading">Watch the events</h2>
	<p id="log-help">
		Use the pad below with a mouse, a finger, a pen or the keyboard (click it first so it has
		focus). Tap, double-tap, press and hold, right-click, drag, pinch or scroll to zoom, twist with
		two fingers, and press <kbd>A</kbd>, the space bar, <kbd>+</kbd>, <kbd>-</kbd>,
		<kbd>[</kbd> or <kbd>]</kbd>. Drags, zooms and twists show as one line that updates. A tap shows
		up about a third of a second late here, because the pad listens for double-taps.
	</p>
	<Example code={logCode}>
		<div class="log-demo">
			<div
				class="log-pad"
				role="group"
				aria-label="Event pad. Tap, drag, or press keys to see the events."
				aria-describedby="log-help"
				{@attach logInput.attach}
			>
				Use me
			</div>
			<p class="sr-only" role="status">{latest}</p>
			<ol class="log-list" aria-label="Recent events">
				{#each events as line, i (i)}
					<li>{line}</li>
				{:else}
					<li>No events yet.</li>
				{/each}
			</ol>
		</div>
	</Example>
	<p class="tab-note">
		With <code>keyTarget: 'element'</code>, the keys work only while focus is inside the element. A
		page with several controlled elements keeps them apart this way. The helper adds
		<code>tabindex="0"</code> if the element has none. It does not add a role or a label, so give
		the element both. The default, <code>'window'</code>, listens everywhere, which suits a page
		with one game on it.
	</p>
</section>

<section class="doc-section" aria-labelledby="keys-heading">
	<h2 id="keys-heading">Map keys to actions</h2>
	<p>
		<code>keys</code> maps a key to an action name. The helper checks the physical key (<code
			>KeyboardEvent.code</code
		>) first, then the typed key. That way
		<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> works on any keyboard layout. Several keys can
		map to one action, and the action is released when the last of them lifts.
		<code>action(name, true)</code> fires once per press, not on key repeat. Mapped keys do not scroll
		the page.
	</p>
	<p>
		The helper ignores keys while focus is in a text field, or while Ctrl, Meta or Alt is held. It
		releases every held action when the window loses focus.
	</p>
	<p>
		These action names mean the same thing everywhere, and a camera responds to them with no extra
		wiring: <code>zoom-in</code>, <code>zoom-out</code>, <code>pan-left</code>,
		<code>pan-right</code>, <code>pan-up</code>, <code>pan-down</code>, <code>rotate-left</code>,
		<code>rotate-right</code>, <code>tilt-up</code>, <code>tilt-down</code> and <code>home</code>.
		You pick the keys.
	</p>
</section>

<section class="doc-section" aria-labelledby="poll-heading">
	<h2 id="poll-heading">Read input as state</h2>
	<p>
		If you would rather ask than be told, read the same input as state. <code>input.pointer</code>,
		<code>input.held</code>, <code>input.dragging</code> and <code>input.altdragging</code> are live.
	</p>
	<p>
		<code>input.take()</code> returns everything since the last call, then resets. That covers
		summed drag, pan, tilt and rotate, the product of zoom factors, lists of presses, taps,
		double-taps and context clicks, and the actions pressed and released. Call it once per frame. It
		suits a fixed-step game loop. It also lets a renderer such as a wasm module get everything in
		one call per frame instead of one per event. Pass <code>true</code> for a gesture such as
		<code>drag</code> or <code>zoom</code> to enable it for polling without a callback.
	</p>
	<CodeBlock code={pollCode} />
</section>

<section class="doc-section" aria-labelledby="camera3d-heading">
	<h2 id="camera3d-heading">Use a 3D camera</h2>
	<p>
		<code>camera3d</code> is the same camera for a perspective view over a ground plane (<code
			>y = 0</code
		>, right-handed, <code>y</code> up). It outputs numbers only:
		<code>eye()</code>, <code>target()</code>, <code>up</code> and <code>fov</code> go to whatever draws.
		Zooming moves the eye toward the point under the cursor, so that point stays put.
	</p>
	<p>
		To turn the camera, use a right-button drag, a Shift drag, or a two-finger twist. To tilt it,
		drag up or down with the right button or Shift, or move two fingers up and down together. <code
			>pitch</code
		>
		is clamped so the view never goes under the ground or over the top. <code>groundAt(x, y)</code>
		is the ground point under a screen point (or
		<code>null</code> above the horizon). <code>screenAt(point)</code> goes the other way, for labels
		and health bars.
	</p>
	<p id="camera3d-help">
		Try it below. Click or tab to the view first. Use <kbd>[</kbd> and <kbd>]</kbd> to turn, and
		<kbd>Page Up</kbd>
		and <kbd>Page Down</kbd> to tilt. The zoom, pan and reset keys are the same as in the 2D demo.
	</p>
	<Example code={camera3dCode}>
		{@render mapView(
			cam3,
			input3d.attach,
			(el) => (canvas3d = el),
			'3D board with four labeled towers',
			'camera3d-help',
			'3D',
			cam3
		)}
	</Example>
	<p class="tab-note">
		Orbiting with a right-button drag suppresses the browser's context menu on the element.
	</p>
	<p class="tab-note">
		The camera takes the same top-left, <code>y</code>-down coordinates as <code>controls</code>.
		Only an app with its own renderer maths needs to flip <code>y</code> for an engine whose vertical
		axis points up.
	</p>
</section>

<section class="doc-section" aria-labelledby="a11y-heading">
	<h2 id="a11y-heading">Accessibility</h2>
	<p>
		The helper covers the keyboard. Every gesture has a standard action, so a keyboard can do
		everything a pointer can. It commits on <code>tap</code> rather than <code>press</code>, so you
		can cancel a press by sliding away. The camera's animated moves (<code>recenter</code> and
		<code>home</code>) jump instead of easing when the user prefers reduced motion.
	</p>
	<p>The rest is up to you, because the helper cannot add controls to your page:</p>
	<ul class="note-list">
		<li>
			Pinch, twist and two-finger pan need an alternative that uses a single pointer, such as one
			finger or a mouse. Add on-screen buttons for each gesture you use, as the camera demos above
			do. A slider bound to <code>cam.zoom</code> also works for zoom.
		</li>
		<li>
			Dragging needs an alternative that does not drag. For a camera, that is the
			<code>pan-*</code> actions plus buttons that trigger them.
		</li>
		<li>
			Give the element a role and an accessible name, and make sure keyboard users can reach it.
			With <code>keyTarget: 'element'</code>, it must be focusable.
		</li>
	</ul>
	<Alert intent="info">
		{#snippet icon()}<IconInfo />{/snippet}
		In development builds, the helper warns once for each gesture that has no matching key actions mapped.
		A camera also warns when a drag pans the view but no <code>pan-*</code> action is mapped. The warnings
		name the missing actions. If your page offers the alternative only as buttons, map the keys too to
		silence the warnings.
	</Alert>
	<p class="tab-note">
		Enabling a gesture sets <code>touch-action</code> on the element so the browser does not scroll
		under it. With <code>axis: 'x'</code>, it allows vertical page scrolling instead. A gesture you
		leave off adds no listener and no <code>touch-action</code>, so a plain page keeps its scroll.
		<code>pointerTypes</code> limits which kinds of pointer the helper handles. Other pointer types pass
		through to the browser untouched.
	</p>
</section>

<style>
	p {
		margin: 0;
	}

	code,
	kbd {
		font-family: var(--hz-font-family-mono, monospace);
		font-size: 0.875em;
	}

	.doc-section {
		display: flex;
		flex-direction: column;
		gap: var(--hz-space-near, 0.75rem);
		margin-block-start: var(--hz-space-away, 2rem);
	}

	.tab-note {
		font-size: var(--hz-font-size-sm, 0.875rem);
		color: var(--hz-color-text-muted, #6b7280);
	}

	.map {
		position: relative;
	}

	.map-stage {
		border: 1px solid var(--hz-color-border, #6b7280);
		border-radius: var(--hz-radius-md, 0.5rem);
		cursor: grab;
		overflow: hidden;
	}

	.map-stage:active {
		cursor: grabbing;
	}

	.map-canvas {
		display: block;
		width: 100%;
		height: 18rem;
	}

	.map-controls {
		position: absolute;
		display: flex;
		flex-direction: column;
		padding: 0.25rem;
		gap: 0.125rem;
		background: var(--hz-color-surface, #ffffff);
		border: 1px solid var(--hz-color-border, #6b7280);
		border-radius: var(--hz-radius-md, 0.5rem);
		/* Covers the gaps between buttons too. */
		touch-action: manipulation;
	}

	.map-zoom {
		inset-block-start: 0.5rem;
		inset-inline-end: 0.5rem;
	}

	/* Up on top, left and right side by side, down below. */
	.map-pan {
		inset-block-end: 0.5rem;
		inset-inline-start: 0.5rem;
		display: grid;
		grid-template-columns: repeat(2, auto);
		grid-template-areas: 'up up' 'left right' 'down down';
		justify-items: center;
	}

	.map-pan > :global(:nth-child(1)) {
		grid-area: up;
	}

	.map-pan > :global(:nth-child(4)) {
		grid-area: down;
	}

	/* Top left, so it never meets the pan pad on a narrow screen with large text. */
	.map-turn {
		inset-block-start: 0.5rem;
		inset-inline-start: 0.5rem;
		display: grid;
		grid-template-columns: repeat(2, auto);
	}

	.log-demo {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 1rem;
	}

	@media (max-width: 40rem) {
		.log-demo {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.log-pad {
		display: grid;
		place-items: center;
		min-height: 10rem;
		border: 1px dashed var(--hz-color-border, #6b7280);
		border-radius: var(--hz-radius-md, 0.5rem);
		color: var(--hz-color-text-muted, #6b7280);
		user-select: none;
	}

	.log-list {
		margin: 0;
		padding-inline-start: 1.25rem;
		min-height: 10rem;
		font-family: var(--hz-font-family-mono, monospace);
		font-size: var(--hz-font-size-sm, 0.875rem);
	}
</style>
