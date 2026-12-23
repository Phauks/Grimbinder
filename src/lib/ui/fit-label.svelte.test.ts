import { afterEach, describe, expect, it } from 'vitest';
import { fitLabel } from './fit-label.ts';

describe('fitLabel', () => {
	afterEach(() => {
		document.body.replaceChildren();
		document.documentElement.style.fontSize = '';
	});

	function label(text: string, maxWidth: string) {
		const node = document.createElement('span');
		node.textContent = text;
		Object.assign(node.style, {
			position: 'absolute',
			width: 'max-content',
			maxWidth,
			overflow: 'hidden',
			fontFamily: 'monospace',
			fontSize: 'calc(1rem * var(--fit, 1))',
			whiteSpace: 'nowrap'
		});
		document.body.append(node);
		return node;
	}
	const cut = (node: HTMLElement) => node.scrollWidth > node.clientWidth;
	const size = (node: HTMLElement) => parseFloat(getComputedStyle(node).fontSize);

	it('shrinks large text until the words fit', () => {
		document.documentElement.style.fontSize = '24px';
		const node = label('Poisoned', '100px');
		expect(cut(node)).toBe(true);
		const done = fitLabel()(node);
		expect(cut(node)).toBe(false);
		expect(size(node)).toBeGreaterThanOrEqual(16);
		expect(size(node)).toBeLessThan(24);
		done?.();
		expect(size(node)).toBe(24);
	});

	it('never goes below the size at 100%', () => {
		document.documentElement.style.fontSize = '24px';
		const node = label('Minions not nominated', '60px');
		fitLabel()(node);
		expect(size(node)).toBeCloseTo(16, 0);
	});

	it('leaves text at the plain size alone, cut or not', () => {
		const node = label('Minions not nominated', '60px');
		fitLabel()(node);
		expect(node.style.getPropertyValue('--fit')).toBe('');
	});
});
