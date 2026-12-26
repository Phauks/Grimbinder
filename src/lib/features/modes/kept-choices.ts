/**
 * What was chosen for a game that Back dropped before it began (Trevor, 2026-12-23: "One step
 * back, everywhere ... and your choices are kept"): its characters, bluffs, Fabled and Loric and
 * Game settings go into the next game New game makes with the same script. Another script starts
 * empty, and so does New game opened any other way. Device-only.
 */
import type { CharacterId, Script } from '#lib/core/data/index.ts';
import { startingRuleCharacters } from '#lib/core/data/script-rules.ts';
import type { Command } from '#lib/core/engine/index.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import { setBluffs } from '#lib/features/bluffs/bluffs.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import type { GameSettings } from '#lib/features/game-settings/game-settings.ts';
import { setupSelection, type SelectionState } from '#lib/features/setup/selection.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { gameModeOf } from './game-mode.ts';
import { readExtras, writeExtras } from './mode-extras.ts';

/** One game's choices, for a game with this script. */
interface KeptChoices {
	script: string;
	selection: Pick<SelectionState, 'selection' | 'standIns' | 'locked' | 'bluffLocks'>;
	/** The characters a rule hid outside the script (Infinite Possibilities). */
	extras?: CharacterId[];
	bluffs: CharacterId[][];
	bluffNames: string[];
	/** The Fabled and Loric put in play here, and the script's own taken out. */
	added: CharacterId[];
	removed: CharacterId[];
	settings?: GameSettings;
}

/** The game its choices go into, as `OpenGame` has it. */
interface Opened {
	game: Game;
	characters: CharacterLookup;
	run: (command: Command) => unknown;
	save: () => Promise<void>;
}

const KEY = 'grim-games:kept-choices:v1';

/** The same characters make the same script, whatever it is called. */
const scriptKey = (script: Script): string =>
	script.entries
		.map((e) => (e.kind === 'official' ? e.id : e.character.id))
		.sort()
		.join(' ');

/** Keeps what was chosen for these games, one per town, as they are about to be dropped. */
export function keepChoices(games: readonly { game: Game; characters: CharacterLookup }[]): void {
	const kept = games.map(({ game, characters }): KeptChoices => {
		const {
			selection = {},
			standIns = {},
			locked = [],
			bluffLocks = []
		} = setupSelection.of(game.gameId) ?? {};
		const inPlay = ruleCharacterIds(game);
		const own = startingRuleCharacters(game.script, characters);
		return {
			script: scriptKey(game.script),
			selection: { selection, standIns, locked, bluffLocks },
			extras: readExtras(game.gameId),
			bluffs: game.bluffs,
			bluffNames: game.bluffNames,
			added: inPlay.filter((id) => !own.includes(id)),
			removed: own.filter((id) => !inPlay.includes(id)),
			...(gameSettings.has(game.gameId) ? { settings: gameSettings.of(game.gameId) } : {})
		};
	});
	writeStored(KEY, kept);
}

export function forgetChoices(): void {
	writeStored(KEY, undefined);
}

/** Puts the kept choices into the games just made, one per town, and forgets them. */
export async function restoreChoices(games: readonly Opened[]): Promise<void> {
	const stored = readStored<KeptChoices[]>(KEY);
	forgetChoices();
	if (!Array.isArray(stored)) return;
	// The first game last, as its selection is the one its setup opens on.
	for (const [i, open] of [...games.entries()].reverse()) {
		const kept = stored[i];
		if (kept?.script === scriptKey(open.game.script)) await restore(kept, open);
	}
}

async function restore(kept: KeptChoices, open: Opened): Promise<void> {
	const { gameId } = open.game;
	restoreSelection(kept, open.game);
	for (const [set, ids] of kept.bluffs.entries())
		for (const command of setBluffs(open.game, set, ids)) open.run(command);
	for (const [set, name] of kept.bluffNames.entries())
		if (name) open.run({ type: 'RenameBluffSet', set, name });
	const inPlay = ruleCharacterIds(open.game);
	for (const characterId of kept.added)
		if (!inPlay.includes(characterId)) open.run({ type: 'AddRuleCharacter', characterId });
	for (const characterId of kept.removed)
		if (inPlay.includes(characterId)) open.run({ type: 'RemoveRuleCharacter', characterId });
	if (kept.settings) {
		// Who runs the game and how fast it goes are New game's own choices, made again there.
		const { narrated: _narrated, slow: _slow, ...settings } = kept.settings;
		void [_narrated, _slow];
		gameSettings.set(gameId, settings);
	}
	await open.save();
}

/** The characters chosen, beside any the new game's mode always has in play (in-play.ts). */
function restoreSelection({ selection, extras = [] }: KeptChoices, game: Game): void {
	const hides = gameModeOf(game)?.setup.pool?.kind === 'script-plus-hidden';
	if (hides && extras.length) writeExtras(game.gameId, extras);
	setupSelection.open(game.gameId, game.seating.length);
	for (const [id, copies] of Object.entries(selection.selection))
		if (hides || !extras.includes(id)) setupSelection.setCopies(id, copies);
	for (const [id, shows] of Object.entries(selection.standIns))
		if (setupSelection.copies(id)) setupSelection.setStandIn(id, shows);
	for (const id of selection.locked)
		if (setupSelection.copies(id) && !setupSelection.isLocked(id)) setupSelection.toggleLock(id);
	for (const [set, ids] of (selection.bluffLocks ?? []).entries())
		setupSelection.setBluffLocks(set, ids);
}
