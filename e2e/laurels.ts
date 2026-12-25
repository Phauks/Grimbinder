import type { Page } from '@playwright/test';
import fixtures from '../src/lib/core/frames/laurels.fixture.json' with { type: 'json' };
import motions from '../src/lib/core/frames/motions.fixture.json' with { type: 'json' };
import { motionId, type Motion } from '../src/lib/core/frames/motion.ts';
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

/** What a frame carries for one of Wildheart's laurel motions: `motionOf('Pulse')`. */
export const motionOf = (name: string) =>
	motionId(motions.find((file) => file.name === name)!.motion as Motion);

/**
 * Puts Wildheart's ten motions in this browser's Library before the app loads: the app comes
 * with none (Trevor, 2026-12-25: "Workshop only, like the laurels").
 */
export async function withMotions(page: Page) {
	await page.addInitScript((files) => {
		const key = 'grim-games:laurel-motions:v1';
		if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(files));
	}, motions);
}
