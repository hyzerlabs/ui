import { describe, it, expect } from 'vitest';
import { data } from './fixture.js';
import { validateSvelte } from '../src/validate.js';

const run = (code: string, intents?: string[]) => validateSvelte(data, code, { intents });
const rules = (code: string, intents?: string[]) =>
	run(code, intents).issues.map((i) => `${i.severity}:${i.rule}`);
const imp = (names: string, from = '@hyzer-labs/ui') =>
	`<script>import { ${names} } from '${from}';</script>\n`;

describe('validate_svelte: each rule fires', () => {
	it('parse: one error and nothing else', () => {
		const r = run('{#if x}<Button>');
		expect(r.ok).toBe(false);
		expect(r.issues.map((i) => i.rule)).toEqual(['parse']);
	});

	it('unknown-export names the closest export', () => {
		const r = run(imp('Buton'));
		expect(r.issues[0]).toMatchObject({ rule: 'unknown-export', suggestion: 'Button' });
	});

	it('wrong-subpath gives the correct import line', () => {
		const r = run(imp('defineConfig'));
		expect(r.issues[0]).toMatchObject({
			rule: 'wrong-subpath',
			suggestion: "import { defineConfig } from '@hyzer-labs/ui/config';"
		});
		expect(rules(imp('Button', '@hyzer-labs/ui/utils'))).toEqual(['error:wrong-subpath']);
	});

	it('deep-import is an error, with the public import when it can be resolved', () => {
		const r = run(`<script>import Button from '@hyzer-labs/ui/components/Button.svelte';</script>`);
		expect(r.issues[0]).toMatchObject({
			rule: 'deep-import',
			suggestion: "import { Button } from '@hyzer-labs/ui';"
		});
		expect(rules(`<script>import x from '@hyzer-labs/ui/dist/index.js';</script>`)).toEqual([
			'error:deep-import'
		]);
	});

	it('unknown-prop is an error on a component with no rest spread', () => {
		expect(rules(`${imp('Metatags')}<Metatags nope="x" />`)).toContain('error:unknown-prop');
	});

	it('unknown-prop is only a warning on a rest-spread component, and only for camelCase', () => {
		expect(rules(`${imp('Card')}<Card fooBar="x">a</Card>`)).toEqual(['warning:unknown-prop']);
		expect(rules(`${imp('Card')}<Card foobar="x">a</Card>`)).toEqual([]);
	});

	it('invalid-value names the allowed values', () => {
		const r = run(`${imp('Button')}<Button intent="nope">a</Button>`);
		expect(r.issues[0]).toMatchObject({ rule: 'invalid-value', severity: 'error' });
		expect(r.issues[0].message).toContain('primary');
		expect(r.issues[0].message).toContain('intents');
		expect(rules(`${imp('Button')}<Button size="huge">a</Button>`)).toEqual([
			'error:invalid-value'
		]);
	});

	it('missing-required names the prop and its type', () => {
		const r = run(`${imp('Modal')}<Modal open>a</Modal>`);
		expect(r.issues[0]).toMatchObject({ rule: 'missing-required', severity: 'error' });
		expect(r.issues[0].message).toContain('title');
		expect(r.issues[0].message).toContain('string');
	});

	it('palette-token warns in a style block and a style attribute', () => {
		expect(rules('<style>a { color: var(--hz-palette-blue-500); }</style>')).toEqual([
			'warning:palette-token'
		]);
		expect(rules('<div style="color: var(--hz-palette-blue-500)"></div>')).toEqual([
			'warning:palette-token'
		]);
	});

	it('reports 1-based positions and sorts by position', () => {
		const r = run(`${imp('Button')}\n<Button intent="nope" size="huge">a</Button>`);
		expect(r.issues.map((i) => [i.line, i.column])).toEqual([
			[3, 9],
			[3, 23]
		]);
	});
});

describe('validate_svelte: what it leaves alone', () => {
	it('accepts a clean snippet', () => {
		const r = run(
			`${imp('Button, Modal')}<Button intent="danger" onclick={go}>x</Button>\n<Modal title="t" open>y</Modal>`
		);
		expect(r).toEqual({ ok: true, issues: [] });
	});

	it('ignores a local component named like a library one', () => {
		const code = `<script>import Button from './Button.svelte';</script><Button intent="nope" fooBar />`;
		expect(rules(code)).toEqual([]);
	});

	it('ignores dynamic values, spreads, bindings, handlers, class, aria and data attributes', () => {
		const code = `${imp('Button')}<Button intent={x} {...rest} bind:element class="a" aria-busy="true" data-x="1" onclick={f}>a</Button>`;
		expect(rules(code)).toEqual([]);
	});

	it('does not flag a missing required prop when a spread could supply it', () => {
		expect(rules(`${imp('Modal')}<Modal {...props}>a</Modal>`)).toEqual([]);
	});

	it('accepts custom intents only when passed in', () => {
		const code = `${imp('Button')}<Button intent="brand">a</Button>`;
		expect(rules(code)).toEqual(['error:invalid-value']);
		expect(rules(code, ['brand'])).toEqual([]);
	});

	it('checks known component tags in a markup-only snippet', () => {
		expect(rules('<Button intent="nope">a</Button>')).toEqual(['error:invalid-value']);
		expect(rules('<Unknown intent="nope">a</Unknown>')).toEqual([]);
	});

	it('ignores spreads on a rest component but warns on camelCase beside them', () => {
		expect(rules(`${imp('Card')}<Card {...rest} fooBar>a</Card>`)).toEqual([
			'warning:unknown-prop'
		]);
	});

	it('treats children and named snippets as satisfying required props', () => {
		expect(rules(`${imp('Alert')}<Alert>text</Alert>`)).toEqual([]);
		expect(rules(`${imp('Alert')}<Alert />`)).toEqual(['error:missing-required']);
	});
});

describe('validate_svelte: style languages and attribute edge cases', () => {
	it.each(['scss', 'less', 'stylus'])('does not fail the parse on <style lang="%s">', (lang) => {
		const code = `${imp('Button')}<Button intent="nope">a</Button>\n<style lang="${lang}">\n  .a { .b { color: red; } }\n  $x: 1\n</style>`;
		expect(rules(code)).toEqual(['error:invalid-value']);
	});

	it('still reports palette tokens inside a non-CSS style block, at the right position', () => {
		const code = `<style lang="scss">\n  a { color: var(--hz-palette-blue-500); }\n</style>`;
		const r = run(code);
		expect(r.issues.map((i) => [i.rule, i.line])).toEqual([['palette-token', 2]]);
	});

	it('still parses plain CSS and postcss style blocks', () => {
		expect(rules('<style>a { color: red; }</style>')).toEqual([]);
		expect(rules('<style lang="postcss">a { color: red; }</style>')).toEqual([]);
		expect(rules('<style lang="css">a { color: red;</style>')).toEqual(['error:parse']);
	});

	it('exempts CSS custom property attributes from unknown-prop', () => {
		expect(rules(`${imp('Metatags')}<Metatags --x="1" />`)).not.toContain('error:unknown-prop');
	});

	it('does not check a markup-only <Tooltip> tag as a component', () => {
		expect(rules('<Tooltip nope="x">a</Tooltip>')).toEqual([]);
	});
});
