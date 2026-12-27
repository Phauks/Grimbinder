import { untrack } from 'svelte';
import type { Character, CharacterId } from '#lib/core/data/index.ts';
import type { Command } from '#lib/core/engine/index.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import type { BluffsFor } from '#lib/core/rules/setup/bluffs-for.ts';
import {
	aroundLocked,
	believerAmong,
	bluffSetFor,
	bluffSetLabel,
	DEMON_SET,
	BELIEVER_SET,
	randomBelieverBluffs,
	randomBluffs,
	setBluffs,
	toggleBluff
} from '#lib/features/bluffs/bluffs.ts';
import { setupSelection } from './selection.svelte.ts';

export interface BluffSetsContext {
	game: Game | undefined;
	characters: CharacterLookup | undefined;
	/** The characters chosen for the bag. */
	chosen: readonly CharacterId[];
	/** Those and the rule characters. */
	inPlay: readonly Character[];
	/** How many bluffs a set holds in this game (`gameBluffs`). */
	perSet: number;
	/** Players, Travellers left out. */
	players: number;
	/** The script's characters, in its order. */
	script: readonly Character[];
	send: (command: Command) => boolean;
	/** A set is full: what was tapped can't go in. */
	onFull: () => void;
	/** A locked bluff stays in until it is unlocked. */
	onHeld: () => void;
}

export interface BluffSet {
	index: number;
	/** Who it is shown to; undefined for one the Storyteller added. */
	who?: BluffsFor;
	name: string;
	bluffs: Character[];
	/** Nobody is shown it, so nothing is chosen for it. */
	off: boolean;
}

/** A character a bluff can be: a good one of the script (https://wiki.bloodontheclocktower.com/Demon). */
const canBluff = (c: Character) => c.type === 'townsfolk' || c.type === 'outsider';

/**
 * The Bluffs step of setup (Trevor, 2026-12-22): every bluff set of the game, the Demon's first,
 * then the Lunatic's while one is chosen, then any the Storyteller added, with one open to fill.
 */
export class BluffSets {
	#context: () => BluffSetsContext;
	#at = $state(DEMON_SET);
	/** The list shows only the open set's bluffs. */
	onlySelected = $state(false);

	constructor(context: () => BluffSetsContext) {
		this.#context = context;
		// The Lunatic taken out again takes their set along, so it isn't left as a "Set 2" nobody
		// added; one the Storyteller named stays.
		let had: string | undefined;
		$effect(() => {
			const { game, send } = this.#context();
			const has = this.#believer;
			if (
				had &&
				!has &&
				game &&
				game.bluffs.length > BELIEVER_SET &&
				!game.bluffNames[BELIEVER_SET]
			)
				if (send({ type: 'RemoveBluffSet', set: BELIEVER_SET }))
					untrack(() => setupSelection.removeBluffSet(BELIEVER_SET));
			had = has;
		});
	}

	readonly #believer: string | undefined = $derived.by(() => {
		const { chosen, characters } = this.#context();
		return characters && believerAmong(chosen, characters);
	});

	/** The sets always there: the Demon's, and the Lunatic's while one is chosen. */
	readonly #fixed: number = $derived(this.#believer ? BELIEVER_SET + 1 : 1);

	readonly sets: BluffSet[] = $derived.by(() => {
		const { game, characters, inPlay, players } = this.#context();
		if (!game || !characters) return [];
		const count = Math.max(this.#fixed, game.bluffs.length);
		return Array.from({ length: count }, (_, index) => {
			const who = bluffSetFor(index, { script: game.script, inPlay, players, characters });
			return {
				index,
				who,
				name: bluffSetLabel(index, this.#believer, game.bluffNames[index]),
				bluffs: (game.bluffs[index] ?? []).flatMap((id) => characters.get(id) ?? []),
				off: who?.shown === false
			};
		});
	});

	/** How many bluffs one set holds. */
	get perSet(): number {
		return this.#context().perSet;
	}

	/** The set being filled. */
	get at(): number {
		return Math.min(this.#at, Math.max(0, this.sets.length - 1));
	}
	set at(index: number) {
		this.#at = index;
	}

	readonly #shown: BluffSet[] = $derived(this.sets.filter((s) => !s.off));
	/** Bluffs chosen, and places for them, over every set somebody is shown. */
	readonly chosen: number = $derived(this.#shown.reduce((n, s) => n + s.bluffs.length, 0));
	readonly places: number = $derived(this.#shown.length * this.perSet);

	/**
	 * What the open set may hold: never a character in play for the Demon's (one already chosen
	 * stays, to be taken out), any good character for the others, but the believer's own.
	 */
	readonly choices: Character[] = $derived.by(() => {
		const { chosen, script } = this.#context();
		const set = this.sets[this.at];
		if (!set || set.off) return [];
		const good = script.filter(canBluff);
		if (set.index === DEMON_SET)
			return good.filter((c) => !chosen.includes(c.id) || set.bluffs.some((b) => b.id === c.id));
		const believer = set.who?.shown ? set.who.character?.id : undefined;
		return good.filter((c) => c.id !== believer);
	});

	#set(index: number, ids: readonly CharacterId[]): void {
		const { game, send } = this.#context();
		if (game) for (const command of setBluffs(game, index, ids)) if (!send(command)) return;
	}

	#ids(index: number): CharacterId[] {
		return this.sets[index]?.bluffs.map((c) => c.id) ?? [];
	}

	/** The open set's locked bluffs: only ever ones it holds. */
	readonly locked: CharacterId[] = $derived.by(() => {
		const held = setupSelection.bluffLocks(this.at);
		return this.#ids(this.at).filter((id) => held.includes(id));
	});

	/** A character tapped, in the list or the set: added, or taken out unless it is locked. */
	toggle(id: CharacterId): void {
		if (this.locked.includes(id)) return this.#context().onHeld();
		const next = toggleBluff(this.#ids(this.at), id, this.perSet);
		if (next) this.#set(this.at, next);
		else this.#context().onFull();
	}

	/** Locks or unlocks a bluff, choosing it first, as a character's lock does. */
	toggleLock(id: CharacterId): void {
		const locked = this.locked;
		if (locked.includes(id))
			return setupSelection.setBluffLocks(
				this.at,
				locked.filter((x) => x !== id)
			);
		if (!this.#ids(this.at).includes(id)) this.toggle(id);
		if (this.#ids(this.at).includes(id)) setupSelection.setBluffLocks(this.at, [...locked, id]);
	}

	/** Takes out the open set's bluffs, but the locked ones. */
	clear(): void {
		this.#set(this.at, this.locked);
	}

	/** Every unlocked place of the open set at random. */
	random(): void {
		const { script, characters, chosen } = this.#context();
		const set = this.sets[this.at];
		if (!set || set.off || !characters) return;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read once
		const locked = new Set(this.locked);
		const good = script
			.filter(canBluff)
			.map((c) => c.id)
			.filter((id) => !locked.has(id));
		const count = this.perSet - locked.size;
		const picked =
			set.index === DEMON_SET
				? // eslint-disable-next-line svelte/prefer-svelte-reactivity -- read once
					randomBluffs(good, new Set(chosen), count, Math.random)
				: randomBelieverBluffs(good, characters, count, Math.random);
		this.#set(set.index, aroundLocked(this.#ids(set.index), locked, picked));
	}

	/** Another set, opened to fill. */
	add(): void {
		const index = this.sets.length;
		this.#set(index, []);
		this.#at = index;
	}

	rename(index: number, name: string): void {
		const { game, send } = this.#context();
		if (game && name.trim() !== (game.bluffNames[index] ?? ''))
			send({ type: 'RenameBluffSet', set: index, name });
	}

	remove(index: number): void {
		if (!this.#context().send({ type: 'RemoveBluffSet', set: index })) return;
		setupSelection.removeBluffSet(index);
		this.#at = Math.max(0, index - 1);
	}
}
