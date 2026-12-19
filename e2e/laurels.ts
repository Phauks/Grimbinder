import type { Page } from '@playwright/test';
import fixtures from '../src/lib/core/frames/laurels.fixture.json' with { type: 'json' };
import { wreathCode } from '../src/lib/core/frames/laurel-file.ts';
import type { Wreath } from '../src/lib/core/frames/laurel.ts';

// Laurels are Workshop items (Trevor, 2026-12-18: "Laurels should be moved to workshop"); the
// six the app drew itself are Wildheart's now. Tests put one in the Library first.

export const OLIVE = fixtures.find((file) => file.id === 'olive')!;

/** Olive's frame id in a colour, and a motion when it moves: its wreath is its form. */
export const oliveFrame = (colour: string, motion?: string) =>
	`${wreathCode(OLIVE.wreath as Wreath)}-${colour}${motion ? `~${motion}` : ''}`;

/** Puts Olive in this browser's Library before the app loads, as a download would. */
export async function withOlive(page: Page) {
	await page.addInitScript((file) => {
		const key = 'grim-games:laurels:v1';
		if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify([file]));
	}, OLIVE);
}
