/**
 * What the pane's Night tab lists (Trevor, 2026-12-23: "why not a button that cycles through the
 * views?"), kept on this device:
 * - 'tonight': who wakes tonight, or between nights every character in play that wakes;
 * - 'script': every character on the script in night order, with each step's night text. By name
 *   alone was a list too many (Trevor, 2026-12-24: "Remove night view without abilities but that
 *   lists all of them").
 */
import { tick } from 'svelte';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

export const NIGHT_LISTS = ['tonight', 'script'] as const;
export type NightList = (typeof NIGHT_LISTS)[number];

const KEY = 'grim.nightList';

export const parseNightList = (raw: unknown): NightList =>
	NIGHT_LISTS.find((list) => list === raw) ?? 'tonight';

class NightListStore {
	current = $state<NightList>(readParsed(KEY, parseNightList));

	/** The other list. */
	next(): void {
		this.current = this.current === 'tonight' ? 'script' : 'tonight';
		// Storage blocked: the choice still applies for this visit.
		writeStored(KEY, this.current);
	}
}

export const nightList = new NightListStore();

/**
 * Makes `change` with the first row in sight, of those that stay, left where it is in `box`:
 * rows come, go and grow around it. Each row names itself in `data-place`.
 */
export async function keepPlace(box: HTMLElement | undefined, change: () => void): Promise<void> {
	if (!box || box.scrollTop === 0) return change();
	const top = () => box.getBoundingClientRect().top;
	const rows = () => [...box.querySelectorAll<HTMLElement>('[data-place]')];
	const seen = rows()
		.map((el) => ({ place: el.dataset.place, rect: el.getBoundingClientRect() }))
		.filter(({ rect }) => rect.bottom > top())
		.map(({ place, rect }) => ({ place, at: rect.top - top() }));
	change();
	await tick();
	// Two of a character share a place: the first of them counts.
	const now = rows();
	for (const { place, at } of seen) {
		const el = now.find((row) => row.dataset.place === place);
		if (!el) continue;
		box.scrollTop += el.getBoundingClientRect().top - top() - at;
		return;
	}
}
