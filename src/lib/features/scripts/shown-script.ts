/**
 * Scripts in the reader's own language (Trevor, 2026-12-23): each device shows a script's words
 * in the first of its languages the script is in, so one table can read it in several. What is
 * saved, sent and played stays as its author wrote it; only a screen's copy is translated.
 */
import {
	fromScript,
	type GameData,
	type LoadedScript,
	type Script,
	type ScriptMeta
} from '#lib/core/data/index.ts';
import type { CharacterLookup } from '#lib/core/model/index.ts';
import {
	type ItemLanguages,
	readersLanguage,
	type Words
} from '#lib/core/workshop/languages/item-languages.ts';
import {
	characterIn,
	metaIn,
	scriptIn,
	wordsIn
} from '#lib/core/workshop/languages/shown-words.ts';

/** The language this device reads an item in, of those it is in. */
export const readIn = (languages: ItemLanguages | undefined): string | undefined =>
	languages &&
	readersLanguage(
		[languages.original, ...Object.keys(languages.words)],
		globalThis.navigator?.languages ?? []
	);

/** Those words, or undefined where the reader has the item's own. */
export const readWords = (languages: ItemLanguages | undefined): Words | undefined =>
	wordsIn(languages, readIn(languages));

/** A script as this device's reader sees it. Never save or send this copy. */
export const shownScript = (script: LoadedScript): LoadedScript =>
	scriptIn(script, readIn(script.languages));

/** A game's script as this device's reader sees it (`fromScript`). */
export const shownGameScript = (script: Script, data: GameData): LoadedScript =>
	shownScript(fromScript(script, data).script);

/** What a game's script says of itself, as this device's reader sees it. */
export const shownMeta = ({ meta, languages }: Script): ScriptMeta | undefined =>
	meta && metaIn(meta, readWords(languages));

/** Its name alone. */
export const shownScriptName = (script: Script): string | undefined => shownMeta(script)?.name;

/** A game's characters as this device's reader sees them; the same lookup when none differ. */
export function shownCharacters(characters: CharacterLookup, script: Script): CharacterLookup {
	const words = readWords(script.languages);
	if (!words) return characters;
	const shown = new Map(characters);
	for (const entry of script.entries) {
		if (entry.kind !== 'custom') continue;
		const own = characters.get(entry.character.id);
		if (own) shown.set(own.id, characterIn(own, words));
	}
	return shown;
}
