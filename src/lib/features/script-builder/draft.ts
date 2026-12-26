/**
 * The script being built, kept on this device so leaving the page loses nothing. Versioned;
 * another version is not read (no migrations, CLAUDE.md).
 */
// The Library's games, which what is read here may name.
import '#lib/features/modes/custom-games.svelte.ts';
import {
	MAX_EXPECTED_COUNT,
	type HomebrewEntries,
	type HomebrewEntry
} from '#lib/core/rules/setup/script-builder.ts';
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import { readMadeFonts, type MadeFonts } from '#lib/core/data/fonts.ts';
import { loadBootlegger, loadSpecialRules } from '#lib/core/data/script-bootlegger.ts';
import {
	SEATED_TYPES,
	type CharacterId,
	type CharacterType,
	type ScriptMeta
} from '#lib/core/data/types.ts';
import type { GameMode } from '#lib/core/modes/types.ts';
import { readSource, type VariationOf } from '#lib/features/scripts/saved-scripts.ts';
import { TEENSYVILLE_MAX_CHARACTERS } from '#lib/features/scripts/picker-rows.ts';
import { knownGame } from '#lib/core/data/game-characters.ts';
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';

/** 2: homebrew characters and their credits; 3: the script it is a variation of (2026-10-17). */
const DRAFT_VERSION = 3;

/** Who made a homebrew character, and its page on the site it came from. */
export interface DraftCredit {
	creator: string;
	url: string;
}

export interface ScriptDraft {
	version: typeof DRAFT_VERSION;
	/**
	 * The game the script is built for (Trevor, 2026-12-18: "choose the game it is built for"),
	 * saved as its `_meta.ruleset`. Absent: Blood on the Clocktower.
	 */
	game?: string;
	name: string;
	author: string;
	/**
	 * The script's own version, such as "1.2" (Trevor, 2026-10-18). Optional, so drafts from
	 * before it and builds that don't know it read each other's drafts unchanged.
	 */
	scriptVersion?: string;
	/** What the script is about (`ScriptMeta.description`), as rich text. */
	description?: string;
	/** The fonts chosen for it (`ScriptMeta.fonts`). Optional like `scriptVersion`. */
	fonts?: MadeFonts;
	/**
	 * The game mode the script is made for, when it changes the counts a script is measured
	 * against (Teensyville; Trevor, 2026-12-18: a Clocktower mode, not a switch). Absent is
	 * Standard. Kept with the draft only: a script's JSON has no field for it, so a script opened
	 * later is judged by its size again (`isTeensyville`).
	 */
	mode?: string;
	/**
	 * The count of a type this script should have, by type id, where the builder set one instead
	 * of the usual count (Trevor, 2026-10-26: some scripts have 1 Demon, some 4). Optional like
	 * `mode`, and kept with the draft only.
	 */
	expected?: Record<string, number>;
	/**
	 * The rules the script brings (Trevor, 2026-12-22): its own lines, one per line of text as
	 * typed, what they do in play, and whole special rule files. Optional like `mode`.
	 */
	rulesText?: string;
	rulesBlock?: CharacterRules;
	specialRules?: NonNullable<ScriptMeta['specialRules']>;
	/** Chosen characters, in the order they were chosen (saving sorts them). */
	ids: CharacterId[];
	/** Definitions of the chosen homebrew characters, by id, as their source wrote them. */
	homebrew: Record<CharacterId, HomebrewEntry>;
	credits: Record<CharacterId, DraftCredit>;
	/** The saved script this draft edits; saving replaces it. */
	editing?: string;
	/** The script this one was edited from; saved with it. */
	variationOf?: VariationOf;
}

type DraftRules = Pick<ScriptDraft, 'rulesText' | 'rulesBlock' | 'specialRules'>;

/** A script's rules as the draft keeps them, for opening it on the builder. */
export function draftRules(meta: ScriptMeta): DraftRules {
	return {
		...(meta.bootlegger?.some((line) => line.trim())
			? { rulesText: meta.bootlegger.join('\n') }
			: {}),
		...(meta.bootleggerRules ? { rulesBlock: meta.bootleggerRules } : {}),
		...(meta.specialRules?.length ? { specialRules: meta.specialRules } : {})
	};
}

/** The draft's rules as the script's `_meta` has them. */
export function metaRules(
	draft: ScriptDraft
): Pick<ScriptMeta, 'bootlegger' | 'bootleggerRules' | 'specialRules'> {
	return {
		bootlegger: draft.rulesText?.split('\n') ?? [],
		...(draft.rulesBlock ? { bootleggerRules: draft.rulesBlock } : {}),
		...(draft.specialRules ? { specialRules: draft.specialRules } : {})
	};
}

/** Stored rules, read as a script's own are. */
function readRules(raw: Record<string, unknown>): DraftRules {
	const meta: ScriptMeta = { name: '' };
	const ignore = () => {};
	loadBootlegger(
		{ bootlegger: text(raw.rulesText).split('\n'), bootleggerRules: raw.rulesBlock },
		meta,
		ignore
	);
	loadSpecialRules({ specialRules: raw.specialRules }, meta, ignore);
	return {
		...draftRules(meta),
		...(text(raw.rulesText) ? { rulesText: text(raw.rulesText) } : {})
	};
}

/** An empty script for `game`, the last game chosen (absent: Blood on the Clocktower). */
export function emptyDraft(game?: string): ScriptDraft {
	return {
		version: DRAFT_VERSION,
		...(game ? { game } : {}),
		name: '',
		author: '',
		ids: [],
		homebrew: {},
		credits: {}
	};
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

function readVariationOf(raw: unknown): VariationOf | undefined {
	if (!isObject(raw) || typeof raw.name !== 'string' || !Array.isArray(raw.json)) return undefined;
	if (!isObject(raw.source) || typeof raw.source.kind !== 'string') return undefined;
	return { name: raw.name, source: readSource(raw.source), json: raw.json };
}

function readExpected(raw: unknown): Record<string, number> | undefined {
	if (!isObject(raw)) return undefined;
	const set: Record<string, number> = {};
	for (const [type, n] of Object.entries(raw))
		if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MAX_EXPECTED_COUNT)
			set[type] = n;
	return Object.keys(set).length ? set : undefined;
}

function readHomebrew(raw: unknown): Record<CharacterId, HomebrewEntry> {
	if (!isObject(raw)) return {};
	return Object.fromEntries(
		Object.entries(raw).flatMap(([id, entry]) => (isObject(entry) ? [[id, entry]] : []))
	);
}

function readCredits(raw: unknown): Record<CharacterId, DraftCredit> {
	if (!isObject(raw)) return {};
	return Object.fromEntries(
		Object.entries(raw).flatMap(([id, c]) =>
			isObject(c) ? [[id, { creator: text(c.creator), url: text(c.url) }]] : []
		)
	);
}

/**
 * A stored draft brought up to this version (1 had official characters only, 2 no
 * variation), or an empty one for the first game when it is missing, damaged or from a newer
 * build. A stored one that names no game is Blood on the Clocktower's.
 */
export function parseDraft(raw: unknown): ScriptDraft {
	const versions: unknown[] = [1, 2, DRAFT_VERSION];
	if (!isObject(raw) || !versions.includes(raw.version)) return emptyDraft(FIRST_GAME.id);
	const variationOf = readVariationOf(raw.variationOf);
	const expected = readExpected(raw.expected);
	const fonts = readMadeFonts(raw.fonts);
	const ids = Array.isArray(raw.ids) ? raw.ids.filter((id) => typeof id === 'string') : [];
	const game = knownGame(raw.game);
	return {
		version: DRAFT_VERSION,
		...(game ? { game } : {}),
		name: text(raw.name),
		author: text(raw.author),
		...(text(raw.scriptVersion) ? { scriptVersion: text(raw.scriptVersion) } : {}),
		...(text(raw.description) ? { description: text(raw.description) } : {}),
		...(fonts ? { fonts } : {}),
		...(typeof raw.mode === 'string' && raw.mode ? { mode: raw.mode } : {}),
		...(expected ? { expected } : {}),
		...readRules(raw),
		ids: [...new Set(ids)],
		homebrew: readHomebrew(raw.homebrew),
		credits: readCredits(raw.credits),
		...(typeof raw.editing === 'string' ? { editing: raw.editing } : {}),
		...(variationOf ? { variationOf } : {})
	};
}

/**
 * A script opened on the builder is a Teensyville one when it is that small, as the script
 * lists judge it (`TEENSYVILLE_MAX_CHARACTERS`); an empty one starts as a full script.
 */
export function isTeensyville(seated: number): boolean {
	return seated > 0 && seated <= TEENSYVILLE_MAX_CHARACTERS;
}

/**
 * The mode a script opened on the builder starts in: the one for scripts as small as it
 * (Teensyville), when this device has one among the game's `modes`.
 */
export function smallScriptMode(
	characters: readonly { type: CharacterType }[],
	modes: readonly GameMode[]
): GameMode | undefined {
	const seated = characters.filter((c) => SEATED_TYPES.some((type) => type === c.type));
	if (!isTeensyville(seated.length)) return undefined;
	return modes.find((m) =>
		isTeensyville(Object.values(m.game?.scripts?.counts ?? {}).reduce((sum, n) => sum + n, 0))
	);
}

export function isEmptyDraft(draft: ScriptDraft): boolean {
	return (
		draft.ids.length === 0 &&
		!draft.name.trim() &&
		!draft.author.trim() &&
		!draft.scriptVersion?.trim() &&
		!draft.description?.trim() &&
		!draft.fonts &&
		!draft.rulesText?.trim() &&
		!draft.specialRules?.length
	);
}

/** The homebrew definitions of the chosen characters only. */
export function chosenHomebrew(draft: ScriptDraft): HomebrewEntries {
	return Object.fromEntries(
		draft.ids.flatMap((id) => (Object.hasOwn(draft.homebrew, id) ? [[id, draft.homebrew[id]]] : []))
	);
}
