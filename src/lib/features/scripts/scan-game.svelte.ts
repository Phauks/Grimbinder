/**
 * The games a scanned sheet may be a script for (Trevor, 2026-12-26, picked "Build it, app
 * finds the game"): the ones on this device, and the Workshop's, looked up only when none of
 * those fits. The names are compared here, so nothing read off the sheet is sent.
 */
import {
	loadScript,
	type Character,
	type GameData,
	type LoadedScript
} from '#lib/core/data/index.ts';
import { BOTC } from '#lib/core/data/ruleset/botc.ts';
import { libraryGames, type LibraryGame } from '#lib/core/data/ruleset/moved-games.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { WorkshopGameNames } from '#lib/core/workshop/workshop-game-names.ts';
// Puts the Library's games where `libraryGames` finds them.
import '#lib/features/modes/custom-games.svelte.ts';
import { fetchGameNames } from '#lib/features/workshop/workshop-api.ts';

export interface DeviceGame {
	id: string;
	ruleset: Ruleset;
	/** Every character a line of its sheet may name, saved scripts' custom ones included. */
	characters: Character[];
	/** A Library game, whose scripts carry it; unset for the app's own. */
	library?: LibraryGame;
}

/** Each Library game's characters as loaded, worked out once. */
const CAST = new WeakMap<LibraryGame, Character[]>();
function castOf(game: LibraryGame, data: GameData): Character[] {
	let cast = CAST.get(game);
	if (!cast) {
		const json = [{ id: '_meta', name: game.ruleset.name, game: game.ruleset }, ...game.characters];
		cast = loadScript(json, data).script?.characters ?? [];
		CAST.set(game, cast);
	}
	return cast;
}

/**
 * This device's games with characters to scan for, the app's own first. `own` are the saved
 * scripts, whose custom characters count for their game.
 */
export function deviceGames(data: GameData, own: readonly LoadedScript[]): DeviceGame[] {
	const games: DeviceGame[] = [
		{ id: BOTC.id, ruleset: BOTC, characters: data.characters.filter((c) => c.edition) },
		...libraryGames().map((library) => ({
			id: library.ruleset.id,
			ruleset: library.ruleset,
			characters: castOf(library, data),
			library
		}))
	];
	return games
		.map((game) => {
			const all = [
				...game.characters,
				...own.filter((s) => rulesetOf(s).id === game.id).flatMap((s) => s.characters)
			];
			return {
				...game,
				characters: all.filter((c, i) => all.findIndex((o) => o.id === c.id) === i)
			};
		})
		.filter((game) => game.characters.length > 0);
}

/** How long the Workshop has to answer before the review goes on without it. */
const WAIT_MS = 8000;

/** The Workshop's games by their characters' names, fetched the first time they are wanted. */
export function workshopNames() {
	let games = $state.raw<WorkshopGameNames[]>();
	let failed = $state(false);
	let asking = false;
	async function look(): Promise<void> {
		if (asking || (games && !failed)) return;
		asking = true;
		failed = false;
		games = undefined;
		let timer: ReturnType<typeof setTimeout> | undefined;
		try {
			games = await Promise.race([
				fetchGameNames(),
				new Promise<never>((_, refuse) => {
					timer = setTimeout(() => refuse(new Error('The Workshop didn’t answer')), WAIT_MS);
				})
			]);
		} catch {
			failed = true;
			games = [];
		} finally {
			clearTimeout(timer);
			asking = false;
		}
	}
	return {
		/** Undefined until they have been looked up. */
		get games() {
			return games;
		},
		/** The last look didn't get through. */
		get failed() {
			return failed;
		},
		look
	};
}
