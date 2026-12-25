/**
 * An item's words as one reader sees them (Trevor, 2026-12-23): a copy of what it holds with
 * each text its translation covers put in its place, and the original left where none does. Only
 * what is shown is translated. A reminder's label is what rules and saved games know it by, so a
 * character keeps its own labels and a token looks its words up as it is drawn (`reminderIn`).
 */
import type { LoadedScript } from '#lib/core/data/script.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import type { Character, ScriptMeta } from '#lib/core/data/types.ts';
import { type ItemLanguages, translationOf, withWords, type Words } from './item-languages.ts';
import { fileTexts } from './item-texts.ts';

/** The texts of a character that are its reminders' labels. */
const LABELS = new Set(['reminders', 'remindersGlobal']);

/** One language's words, or undefined for the language it is written in or one it isn't in. */
export function wordsIn(
	languages: ItemLanguages | undefined,
	language: string | undefined
): Words | undefined {
	return language && languages && Object.hasOwn(languages.words, language)
		? languages.words[language]
		: undefined;
}

/** `value` with `text` at the end of `path`, copying only what is on the way. */
function withText(value: unknown, [step, ...rest]: readonly (string | number)[], text: string) {
	if (step === undefined) return text;
	const copy = (Array.isArray(value) ? [...value] : { ...(value as object) }) as Record<
		string | number,
		unknown
	>;
	copy[step] = withText(copy[step], rest, text);
	return copy;
}

/** A file, or a part of one at `at` in it, with its words in one language. */
function shown<T>(
	kind: Parameters<typeof fileTexts>[0],
	file: T,
	at: string,
	words: Words | undefined
): T {
	if (!words) return file;
	let out: unknown = file;
	for (const { place, field, text, path } of fileTexts(kind, file)) {
		if (LABELS.has(field)) continue;
		const found = translationOf(words, { place: `file.${at}${place}`, text });
		if (found) out = withText(out, path, found.text);
	}
	return out as T;
}

/** A character with its name, ability and night text in one language. */
export const characterIn = (character: Character, words: Words | undefined): Character =>
	shown('character', character, `${character.id}.`, words);

/** A script's own name, description and rules in one language. */
export function metaIn(meta: ScriptMeta, words: Words | undefined): ScriptMeta {
	if (!words) return meta;
	const [own] = shown('script', [{ ...meta, id: '_meta' }], '', words) as (ScriptMeta & {
		id?: string;
	})[];
	delete own.id;
	const name = translationOf(words, { place: 'name', text: meta.name })?.text;
	return name ? { ...own, name } : own;
}

/** A game's own words (its types, teams, rounds and rulebook) in one language. */
export const rulesetIn = (ruleset: Ruleset, words: Words | undefined): Ruleset =>
	shown('game-mode', { game: ruleset }, '', words).game;

/** What a character's reminder reads in one language; its own label where none does. */
export function reminderIn(
	character: Pick<Character, 'id' | 'reminders' | 'remindersGlobal'>,
	label: string,
	words: Words | undefined
): string {
	if (!words) return label;
	for (const field of ['reminders', 'remindersGlobal'] as const) {
		for (const [index, own] of character[field].entries()) {
			if (own !== label) continue;
			const place = `file.${character.id}.${field}.${index}`;
			const found = translationOf(words, { place, text: label });
			if (found) return found.text;
		}
	}
	return label;
}

/** A script as one reader sees it: its name, its own characters and its game's words. */
export function scriptIn(script: LoadedScript, language: string | undefined): LoadedScript {
	const words = wordsIn(script.languages, language);
	if (!words) return script;
	const own = new Set(script.homebrew);
	const meta = metaIn(script.meta, words);
	if (meta.game) meta.game = rulesetIn(meta.game, words);
	return {
		...script,
		name: translationOf(words, { place: 'name', text: script.name })?.text ?? script.name,
		meta,
		characters: script.characters.map((c) => (own.has(c.id) ? characterIn(c, words) : c))
	};
}

/**
 * A game's languages as one of its scripts carries them: the script's own name in the game's
 * file is the script's, a character's words are where a script has them, and the game's stay.
 */
export function gameScriptLanguages(
	{ original, words }: ItemLanguages,
	scriptId: string
): ItemLanguages {
	const place = (at: string) => {
		if (at === `file.scripts.${scriptId}.name`) return 'name';
		if (at.startsWith('file.characters.')) return at.replace('.characters', '');
		return at.startsWith('file.game.') ? at : undefined;
	};
	const moved = Object.entries(words).flatMap(([language, all]) => {
		const kept = Object.entries(all).flatMap(([at, found]) => {
			const to = place(at);
			return to ? [[to, found] as const] : [];
		});
		return kept.length ? [[language, Object.fromEntries(kept)] as const] : [];
	});
	return { original, words: Object.fromEntries(moved) };
}

/** The languages a game's script takes with it: words for its own characters, name and game. */
export function scriptLanguages(
	languages: ItemLanguages | undefined,
	characterIds: readonly string[]
): ItemLanguages | undefined {
	if (!languages) return undefined;
	const parts = new Set(['_meta', 'game', ...characterIds]);
	const words = Object.entries(languages.words).flatMap(([language, all]) => {
		const kept = Object.entries(all).filter(
			([at]) => at === 'name' || (at.startsWith('file.') && parts.has(at.split('.')[1]))
		);
		return kept.length ? [[language, Object.fromEntries(kept)] as const] : [];
	});
	return withWords({ original: languages.original, words: Object.fromEntries(words) });
}
