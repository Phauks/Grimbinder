/**
 * The info token sets in the Library (Trevor, 2026-12-18: info tokens become Workshop items),
 * and which of them are in play. Several sets may be in play at once for a game (Trevor,
 * 2026-12-18: "botc has default cards, but you can also add custom ones"); the Info tokens
 * page's Card sets drop-down and the Library's "Use in games" switch tick them.
 */
import { readInfoTokenSet, type InfoTokenSet } from '#lib/core/data/info-token-sets.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

export const CARD_SETS_KEY = 'grim-games:info-token-sets:v1';

interface Stored {
	sets: InfoTokenSet[];
	/** The ids of the sets in play. */
	on: string[];
}

/** What was stored, each set read again as a file is; anything else is dropped. */
export function parseStoredSets(raw: unknown): Stored {
	if (typeof raw !== 'object' || raw === null) return { sets: [], on: [] };
	const { sets, on } = raw as { sets?: unknown; on?: unknown };
	const read: InfoTokenSet[] = [];
	for (const item of Array.isArray(sets) ? sets : []) {
		const checked = readInfoTokenSet(item);
		if (checked.ok && !read.some((s) => s.id === checked.set.id)) read.push(checked.set);
	}
	const has = (id: unknown): id is string => read.some((s) => s.id === id);
	return {
		sets: read,
		on: Array.isArray(on) ? on.filter(has) : []
	};
}

class InfoTokenSets {
	#stored = $state.raw<Stored>(parseStoredSets(readStored(CARD_SETS_KEY)));

	/** Every set on this device, by name. */
	get list(): readonly InfoTokenSet[] {
		return [...this.#stored.sets].sort((a, b) => a.name.localeCompare(b.name));
	}

	get(id: string): InfoTokenSet | undefined {
		return this.#stored.sets.find((s) => s.id === id);
	}

	/** The sets worded for `game`, by name. */
	forGame(game: string): InfoTokenSet[] {
		return this.list.filter((s) => s.game === game);
	}

	isOn(id: string): boolean {
		return this.#stored.on.includes(id);
	}

	/** The sets in play for `game`, by name. */
	inPlay(game: string): InfoTokenSet[] {
		return this.forGame(game).filter((s) => this.isOn(s.id));
	}

	#save(next: Stored): void {
		this.#stored = next;
		// Storage blocked: the sets still work until the page reloads.
		writeStored(CARD_SETS_KEY, next);
	}

	setOn(id: string, on: boolean): void {
		if (!this.get(id) || this.isOn(id) === on) return;
		const others = this.#stored.on.filter((other) => other !== id);
		this.#save({ ...this.#stored, on: on ? [...others, id] : others });
	}

	/** Puts the sets in play for `game` to exactly `ids`; other games' stay as they are. */
	setInPlay(game: string, ids: readonly string[]): void {
		const mine = new Set(this.forGame(game).map((s) => s.id));
		const kept = this.#stored.on.filter((id) => !mine.has(id));
		this.#save({ ...this.#stored, on: [...kept, ...ids.filter((id) => mine.has(id))] });
	}

	/**
	 * Adds a set, or replaces the one with its id (a newer version), which stays in play or out
	 * as it was; a new set starts in play, as Download means "use these cards".
	 */
	add(set: InfoTokenSet): void {
		const had = this.get(set.id) !== undefined;
		const sets = [...this.#stored.sets.filter((s) => s.id !== set.id), set];
		const on = had || this.isOn(set.id) ? this.#stored.on : [...this.#stored.on, set.id];
		this.#save({ sets, on });
	}

	/** Shows the account's sets, each in play or not (library-items-sync.svelte.ts). */
	show(sets: readonly { set: InfoTokenSet; on: boolean }[]): void {
		this.#save({
			sets: sets.map(({ set }) => set),
			on: sets.flatMap(({ set, on }) => (on ? [set.id] : []))
		});
	}

	remove(id: string): void {
		this.#save({
			sets: this.#stored.sets.filter((s) => s.id !== id),
			on: this.#stored.on.filter((other) => other !== id)
		});
	}
}

export const infoTokenSets = new InfoTokenSets();
