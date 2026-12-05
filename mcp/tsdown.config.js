import { defineConfig } from 'tsdown';

export default defineConfig({
	entry: ['src/stdio.ts'],
	format: 'esm',
	platform: 'node',
	// The contrast math is imported from the UI package's source and bundled
	// here, so this package carries no runtime dependency on @hyzer-labs/ui.
	// The SDK, zod and svelte stay external (real dependencies).
	tsconfig: 'tsconfig.json'
});
