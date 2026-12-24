import { tick, untrack } from 'svelte';

/** Whether a page that covers everything is up (the sign-in page), set by the root layout. */
let covered = $state(false);
export const overlaysAside = {
	set current(on: boolean) {
		covered = on;
	},
	/** Once all of them are back, so what opens next opens over them. */
	back: (): Promise<void> => comingBack
};

/** Those waiting to come back, each with the layer it was on (layers.ts). */
const returning: { layer: number; back: () => void }[] = [];
let comingBack = Promise.resolve();
const frame = () => new Promise((done) => requestAnimationFrame(done));

/**
 * One after another from the lowest: Zag closes a dialog when one it opened over opens after it,
 * and each takes its place in the order a frame after it opens.
 */
async function comeBack(): Promise<void> {
	await tick();
	returning.sort((a, b) => a.layer - b.layer);
	for (let next = returning.shift(); next; next = returning.shift()) {
		next.back();
		await tick();
		await frame();
		await frame();
	}
}

/**
 * A dialog or sheet that was open when such a page came steps aside for it and is back when it
 * goes, still open to whoever opened it. One opened since stays: it belongs to that page.
 */
export function stepsAside(isOpen: () => boolean, layer: () => number): { readonly away: boolean } {
	let away = $state(false);
	let first = true;
	$effect.pre(() => {
		const now = covered;
		untrack(() => {
			if (now) away = !first && isOpen();
			else if (away) {
				returning.push({ layer: layer(), back: () => (away = false) });
				if (returning.length === 1) comingBack = comeBack();
			}
		});
		first = false;
	});
	return {
		get away() {
			return away;
		}
	};
}
