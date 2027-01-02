import { expect, it } from 'vitest';
import { loneControl, pressValue, screenTitle, type ScreenPart } from './screens.ts';

const screen = (...parts: ScreenPart[]) => ({ id: 'menu', width: 100, height: 100, parts });
const control = (id: number, more: Partial<ScreenPart> = {}): ScreenPart => ({
	...{ id, kind: 'button', words: 'Go', size: 90, press: true },
	...more
});

it('is called by its largest words that are not a control', () => {
	const words = (id: number, text: string, size: number): ScreenPart => ({
		...{ id, kind: 'box', words: text, size }
	});
	const inside = { id: 1, kind: 'box', parts: [words(2, 'Choose a hero', 40)] } as const;
	expect(screenTitle(screen(words(3, 'Level', 20), inside as never, control(4)))).toBe(
		'Choose a hero'
	);
	expect(screenTitle(screen(control(4)))).toBeUndefined();
});

it('with one button or toggle to press is pressed where it lies', () => {
	expect(loneControl(screen(control(1), control(2, { off: true })))?.id).toBe(1);
	expect(loneControl(screen(control(1), control(2)))).toBeUndefined();
	expect(loneControl(screen(control(1, { kind: 'slider' })))).toBeUndefined();
});

it('takes only a value the part can have', () => {
	const slider = control(1, { kind: 'slider', least: 0, most: 13, steps: true });
	expect(['5.2', '14', '', undefined].map((value) => pressValue(slider, value))).toEqual([
		'5',
		undefined,
		undefined,
		undefined
	]);
	expect(pressValue(control(1, { kind: 'toggle' }), 'True')).toBe('True');
	expect(pressValue(control(1, { kind: 'toggle' }), 'rm')).toBeUndefined();
	expect(pressValue(control(1, { off: true }), '-1')).toBeUndefined();
	const age = control(1, { kind: 'input', only: 'whole', longest: 3 });
	expect(['12', '1234', 'old', '', 5].map((value) => pressValue(age, value))).toEqual([
		...['12', '123', undefined, '', undefined]
	]);
	const map = control(1, { kind: 'choice', options: ['Small', 'Large'] });
	expect(['1', '2', 'Small'].map((value) => pressValue(map, value))).toEqual([
		...['1', undefined, undefined]
	]);
});
