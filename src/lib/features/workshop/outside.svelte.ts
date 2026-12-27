/**
 * What the Workshop says of other makers' games and script sites (core `workshop-outside.ts`):
 * asked for the first time a screen meets a game or a link the app doesn't know, once a visit, so
 * most people never ask. Until it answers, a game goes by its id and a site by its address.
 */
import {
	scriptOnSites,
	type OutsideSite,
	type WorkshopOutside
} from '#lib/core/workshop/workshop-outside.ts';

let known = $state.raw<WorkshopOutside>();
let asking: Promise<void> | undefined;
/** Drawing a screen asks once a visit; opening a link asks again when that failed. */
let asked = false;

async function ask(): Promise<void> {
	try {
		// Loaded now: every screen names games, and few need this.
		const { fetchOutside } = await import('./workshop-api.ts');
		known = await fetchOutside();
	} catch {
		// Offline: expected, and names stay as they are.
	}
}

function look(): WorkshopOutside | undefined {
	if (!known && !asked) void outside.load();
	return known;
}

export const outside = {
	/** Fetches it unless it is here; one already on its way is waited for. */
	load(): Promise<void> {
		asked = true;
		if (known) return Promise.resolve();
		asking ??= ask().finally(() => (asking = undefined));
		return asking;
	},
	/** The ids of other makers' games that Workshop items are for. */
	get games(): readonly string[] {
		return (look()?.games ?? []).map((game) => game.id);
	},
	gameName: (id: string): string | undefined => look()?.games.find((game) => game.id === id)?.name,
	site: (item: string): OutsideSite | undefined => look()?.sites.find((site) => site.item === item),
	/** The script a link names on a site with a connector in the Workshop. */
	script: (link: string): ReturnType<typeof scriptOnSites> =>
		scriptOnSites(look()?.sites ?? [], link),
	/** For tests: as if it had answered this. */
	show(answer: WorkshopOutside): void {
		known = answer;
	}
};
