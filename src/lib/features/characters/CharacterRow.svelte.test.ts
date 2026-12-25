import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Character } from '#lib/core/data/index.ts';
import CharacterRow from './CharacterRow.svelte';
import '#lib/ui/tokens/base.css';

const gunfighter = {
	id: 'gunfighter',
	name: 'Gunfighter',
	type: 'townsfolk',
	edition: 'tb',
	ability: 'An ability.',
	reminders: [],
	remindersGlobal: []
} as unknown as Character;

describe('CharacterRow ring', () => {
	// Trevor, 2026-12-23: "Icons should render beneath color of team". The Gunfighter's arrow and
	// bow reach the corners of its picture, which crossed the blue ring.
	it.each([{ info: false }, { info: true }])(
		'keeps the icon beneath the team colour ($info)',
		async ({ info }) => {
			const screen = render(CharacterRow, { character: gunfighter, info });
			// The theme sets the team colours in the app; without one the ring draws no colour at all.
			screen.container.style.setProperty('--good', 'blue');
			const ring = screen.container.querySelector<HTMLElement>('.ring')!;
			const icon = ring.querySelector('img')!;
			expect(parseFloat(getComputedStyle(ring).borderWidth)).toBeGreaterThan(2);
			const box = ring.getBoundingClientRect();
			const picture = icon.getBoundingClientRect();
			const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
			// Halfway through the ring's colour, on the diagonal, which the picture's corners reach.
			const reach =
				(box.width / 2 - parseFloat(getComputedStyle(ring).borderWidth) / 2) * Math.SQRT1_2;
			expect(picture.width / 2).toBeGreaterThan(reach);
			for (const [x, y] of [
				[-1, -1],
				[1, -1],
				[-1, 1],
				[1, 1]
			]) {
				const top = document.elementFromPoint(middle.x + x * reach, middle.y + y * reach);
				expect(top).toBe(ring);
			}
			expect(document.elementFromPoint(middle.x, middle.y)).toBe(icon);
		}
	);
});
