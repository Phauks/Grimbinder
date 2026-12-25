/**
 * A mode or special rule as New game and Character selection list it for the game being set up
 * (Trevor, 2026-12-17: modes are "verified against a version number of the game"): only files
 * written for that game are offered, and one written for an older or newer version of its rules
 * says so in its name. It stays playable; the Storyteller decides (warn, never lock).
 */
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	gameFit,
	type GameMode,
	type GameVersion,
	type SpecialRule
} from '#lib/core/modes/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { knownGameName } from './game-names.ts';

type File = Pick<GameMode | SpecialRule, 'games'>;

/** The files written for this game, at any version. */
export function forGame<T extends File>(files: readonly T[], ruleset: Ruleset): T[] {
	return files.filter((f) => gameFit(f, ruleset) !== 'other-game');
}

const NOTES = {
	older: 'modes.fit.older',
	newer: 'modes.fit.newer',
	'other-game': 'modes.fit.otherGame'
} as const;

/** Why a file may not fit this game ("for older rules"), or undefined when it fits. */
function fitNote(file: File, ruleset: Ruleset): string | undefined {
	const fit = gameFit(file, ruleset);
	return fit === 'fits' ? undefined : t(NOTES[fit]);
}

/** A file's name, marked when it was written for another version of this game's rules. */
export function fitName(file: File & { name: string }, ruleset: Ruleset): string {
	const note = fitNote(file, ruleset);
	return note ? t('modes.fit.named', { name: file.name, note }) : file.name;
}

/** A mode's name in the Game mode drop-down: marked Beta, and with its note when it has one. */
export function betaName(file: File & { name: string }, ruleset: Ruleset | undefined): string {
	const note = ruleset && fitNote(file, ruleset);
	return note
		? t('modes.fit.beta', { name: file.name, note })
		: t('modes.beta', { name: file.name });
}

/**
 * A game a file is written for, as Inspect names it: "Werewolf". Its version shows only when the
 * file may not fit the one the app plays, beside the app's own.
 */
export function gameLine(game: GameVersion): string {
	const ruleset = rulesetById(game.id);
	if (!ruleset) return knownGameName(game.id) ?? game.id;
	return gameFit({ games: [game] }, ruleset) === 'fits'
		? ruleset.name
		: t('modes.gameVersionNow', {
				game: ruleset.name,
				version: game.version,
				current: ruleset.version
			});
}
