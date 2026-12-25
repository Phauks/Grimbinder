/**
 * Scripts a game mode can be played with, chosen the same way as on New game's Standard tab:
 * the official editions, the script last played from Search, and recent custom scripts. A
 * mode with its own scripts (Two Towns) loads them from their links instead.
 */
import { gameScriptLanguages } from '#lib/core/workshop/languages/shown-words.ts';
import { gameKey } from '#lib/features/library/library-items.ts';
import { itemLanguages } from '#lib/features/workshop/workshop-downloads.svelte.ts';
import {
	collectionScriptKey,
	collectionScripts,
	editionScript,
	loadScript,
	OFFICIAL_EDITIONS,
	SCRIPT_COLLECTIONS,
	type CollectionScript,
	type GameData,
	type LoadedScript,
	type Script
} from '#lib/core/data/index.ts';
import {
	gameScriptJson,
	gameScripts,
	type GameFile,
	type SourceLink
} from '#lib/core/modes/index.ts';
import { customGames, OWN_GAME } from './custom-games.svelte.ts';
import { resolveLink } from '#lib/features/scripts/script-links.ts';
import { botcScriptSource } from '#lib/features/scripts/saved-scripts.ts';
import {
	QUICK_PLAY_ID,
	quickPlayScript,
	recentScripts
} from '#lib/features/scripts/current-script.svelte.ts';
import { profileScripts } from '#lib/features/account/profile-scripts.svelte.ts';
import {
	reloadSavedScript,
	withLanguages,
	sameScript,
	type SavedScript,
	type ScriptSource
} from '#lib/features/scripts/saved-scripts.ts';
import { scriptVersion } from '#lib/features/player/player-script.ts';
import { scriptJsonName } from '#lib/features/scripts/script-names.ts';

export type ScriptChoice = string;

export interface ScriptChoiceOption {
	value: ScriptChoice;
	label: string;
	/** Shown under the name with the version (Trevor, 2026-10-18), when the script says. */
	author?: string;
	version?: string;
	/** The heading it is listed under in the script search. */
	group?: 'recent' | 'library';
	/** Where the saved script came from; undefined for the base three. */
	source?: ScriptSource;
	/** The saved script in TPI's format; undefined for the base three. */
	json?: unknown[];
}

function savedMeta(saved: Pick<SavedScript, 'json'>) {
	return saved.json.find(
		(e): e is { id: string; author?: unknown; version?: unknown } =>
			typeof e === 'object' && e !== null && (e as { id?: unknown }).id === '_meta'
	);
}

/** The author a saved script's own `_meta` names, if any. */
function savedAuthor(saved: Pick<SavedScript, 'json'>): string | undefined {
	const meta = savedMeta(saved);
	return typeof meta?.author === 'string' && meta.author.trim() ? meta.author : undefined;
}

/** Its BotC Scripts version, or else the version its own `_meta` names. */
function savedVersion(saved: Pick<SavedScript, 'json' | 'source'>): string | undefined {
	const version = savedMeta(saved)?.version;
	return scriptVersion(saved, typeof version === 'string' ? { version } : undefined);
}

function savedOption(saved: SavedScript, value: ScriptChoice): ScriptChoiceOption {
	const author = savedAuthor(saved);
	const version = savedVersion(saved);
	return {
		value,
		label: saved.name,
		...(author ? { author } : {}),
		...(version ? { version } : {}),
		source: saved.source,
		json: saved.json
	};
}

export function scriptChoices(): ScriptChoiceOption[] {
	const quick = quickPlayScript.saved;
	return [
		...OFFICIAL_EDITIONS.map((e) => ({ value: e.id as string, label: e.name })),
		...(quick ? [savedOption(quick, `recent:${QUICK_PLAY_ID}`)] : []),
		...recentScripts.list
			.filter((s) => !s.edition)
			.slice(0, 3)
			.map((s) => savedOption(s, `recent:${s.scriptId}`))
	];
}

/**
 * Every script the search on New game offers (Trevor, 2026-10-19: easy to reach with 50
 * scripts): the recent ones, most recently used first, then the rest of the account's
 * Library. The base three are chips beside it, so they are left out.
 */
export function searchableScripts(): ScriptChoiceOption[] {
	const quick = quickPlayScript.saved;
	const recent = [...(quick ? [quick] : []), ...recentScripts.list.filter((s) => !s.edition)];
	return [
		...recent.map((s) => ({ ...savedOption(s, `recent:${s.scriptId}`), group: 'recent' as const })),
		...profileScripts.list
			.filter((entry) => !recent.some((s) => sameScript(s, { json: entry.script.json })))
			.map((entry) => {
				const author = savedAuthor(entry.script);
				const version = savedVersion(entry.script);
				return {
					value: `profile:${entry.id}`,
					label: entry.script.name,
					...(author ? { author } : {}),
					...(version ? { version } : {}),
					group: 'library' as const,
					source: entry.script.source,
					json: entry.script.json
				};
			})
	];
}

/** A bundled collection script's choice value (`script-collections.ts`). */
export const collectionChoiceValue = (script: CollectionScript): ScriptChoice =>
	`collection:${collectionScriptKey(script)}`;

/** Every collection script, once each (a script can sit in two collections). */
export function collectionChoices(): ScriptChoiceOption[] {
	const all = SCRIPT_COLLECTIONS.flatMap(collectionScripts);
	const keys = all.map(collectionScriptKey);
	return all
		.filter((s, i) => keys.indexOf(keys[i]) === i)
		.map((s) => {
			const author = savedAuthor({ json: s.json });
			return {
				value: collectionChoiceValue(s),
				label: scriptJsonName(s.json) || collectionScriptKey(s),
				...(author ? { author } : {}),
				...('scriptId' in s
					? {
							version: s.version,
							source: botcScriptSource(s.scriptId, s.version)
						}
					: { source: { kind: 'bundled' } as const }),
				json: s.json
			};
		});
}

/** The game of one's own a choice names, or one of its scripts does. */
export function ownGameFile(choice: string): GameFile | undefined {
	if (!choice.startsWith(OWN_GAME)) return undefined;
	const [id] = choice.slice(OWN_GAME.length).split(':');
	return customGames.list.find((g) => g.id === id);
}

/** The scripts a game of one's own comes with (`GameFile.scripts`), each carrying the game. */
export function ownGameScripts(file: GameFile): ScriptChoiceOption[] {
	return gameScripts(file).map((script) => ({
		value: `${OWN_GAME}${file.id}:${script.id}`,
		label: script.name,
		...(script.author ? { author: script.author } : {}),
		source: { kind: 'game', name: file.name } as const,
		json: gameScriptJson(file, script)
	}));
}

/** The scripts of every game of one's own. */
export const ownGameChoices = (): ScriptChoiceOption[] => customGames.list.flatMap(ownGameScripts);

/** The character ids a script in TPI's format lists, in order. */
function jsonIds(json: readonly unknown[]): string[] {
	return json.flatMap((e) => {
		const id = typeof e === 'string' ? e : (e as { id?: unknown } | null)?.id;
		return typeof id === 'string' && id !== '_meta' ? [id] : [];
	});
}

/**
 * The saved script a game's script was started from (Trevor, backlog L14: Game info links
 * the script to its source page): one of the recent or Library scripts with its name and
 * author, preferring the one with its version, then the one with its characters. Undefined
 * when none matches.
 */
export function savedChoiceFor(script: Script): ScriptChoiceOption | undefined {
	const name = script.meta?.name?.trim();
	if (!name) return undefined;
	const author = script.meta?.author?.trim() || undefined;
	const version = script.meta?.version?.trim() || undefined;
	const named = searchableScripts().filter((o) => o.label === name && o.author === author);
	const ids = script.entries.map((e) => (e.kind === 'official' ? e.id : e.character.id)).join(',');
	return (
		(version && named.find((o) => o.version === version)) ||
		named.find((o) => o.json && jsonIds(o.json).join(',') === ids) ||
		named[0]
	);
}

/**
 * Whether a remembered choice can still be played: a game of one's own can be gone since with
 * its scripts, and so can one of the app's that moved to the Workshop.
 */
export function stillHere(choice: ScriptChoice): boolean {
	if (choice.startsWith(OWN_GAME)) return ownGameFile(choice) !== undefined;
	return !choice.startsWith('collection:') || collectionChoices().some((o) => o.value === choice);
}

export function loadScriptChoice(choice: ScriptChoice, data: GameData): LoadedScript {
	const quick = quickPlayScript.saved;
	const recent = choice.startsWith('recent:')
		? [...(quick ? [quick] : []), ...recentScripts.list].find(
				(s) => `recent:${s.scriptId}` === choice
			)
		: undefined;
	const profile = choice.startsWith('profile:')
		? profileScripts.list.find((entry) => `profile:${entry.id}` === choice)
		: undefined;
	const own = ownGameFile(choice);
	const listed = choice.startsWith('collection:')
		? collectionChoices().find((o) => o.value === choice)
		: own && ownGameScripts(own).find((o) => o.value === choice);
	const loaded = recent
		? reloadSavedScript(recent, data)
		: profile
			? loadScript(profile.script.json, data).script
			: listed?.json
				? loadScript(listed.json, data).script
				: editionScript(choice, data);
	if (!loaded) throw new Error('the chosen script could not be loaded');
	const ofGame = own && itemLanguages.get(gameKey(own.id));
	if (ofGame)
		return { ...loaded, languages: gameScriptLanguages(ofGame, choice.split(':').at(-1) ?? '') };
	return profile ? withLanguages(loaded, profile.script) : loaded;
}

/** Where a choice's script came from: a saved script's own source, or an edition. */
export function scriptChoiceSource(choice: ScriptChoice): ScriptSource {
	return (
		[...scriptChoices(), ...collectionChoices(), ...ownGameChoices(), ...searchableScripts()].find(
			(o) => o.value === choice
		)?.source ?? {
			kind: 'edition'
		}
	);
}

/** A mode's own script, from its link (BotC Scripts through our Worker). */
export async function loadLinkedScript(link: SourceLink, data: GameData): Promise<LoadedScript> {
	const { fetchLinkTarget } = await import('#lib/features/scripts/fetch-script.ts');
	const fetched = await fetchLinkTarget(resolveLink(link.url), link.url);
	const result = loadScript(JSON.parse(fetched.text), data);
	if (!result.script) throw new Error(`${link.title} could not be loaded`);
	return result.script;
}
