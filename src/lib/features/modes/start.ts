import { toScript, type GameData, type LoadedScript, type Script } from '#lib/core/data/index.ts';
import {
	campaignRule,
	inPlayFor,
	modeScript,
	STANDARD,
	withRules,
	type GameMode,
	type JinxedPairs,
	type SpecialRule,
	type StackedPick,
	type StorytellerRestrictions
} from '#lib/core/modes/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import type { GameRule } from '#lib/core/model/game-rule.ts';
import { gameRuleOf, keptSpecialRules } from '#lib/core/modes/kept-files.ts';
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { findMode } from './custom-modes.svelte.ts';
import { readGameMode, writeGameMode } from './game-mode-store.ts';
import { saveCampaign, type Campaign } from './campaigns.ts';
import { seedInPlay } from './in-play.ts';
import { saveTownGroup } from './town-groups.ts';

/** A started game: what a start flow writes the chosen special rules into. */
interface Started {
	game: { gameId: GameId; seating: readonly unknown[]; script: Script };
	run: (command: { type: 'AddRule'; rule: GameRule }) => { ok: boolean };
	save: () => Promise<void>;
}

/**
 * The picks on top of the mode split as they are kept: the game modes stacked on it, beside the
 * game on this device, and the special rules, in the game itself (M103 step 2c).
 */
export function splitPicks(picks: readonly StackedPick[]): {
	stacked: GameMode[];
	special: SpecialRule[];
} {
	return {
		stacked: picks.flatMap((p) => (p.kind === 'special-rule' ? [] : [p])),
		special: picks.flatMap((p) => (p.kind === 'special-rule' ? [p] : []))
	};
}

/** Puts the chosen special rules in a new game, and saves it. */
async function keepRules(open: Started, special: readonly SpecialRule[]): Promise<void> {
	for (const rule of special) open.run({ type: 'AddRule', rule: gameRuleOf(rule) });
	if (special.length) await open.save();
}

interface StartInput<G> {
	modeId: string;
	/** The game modes and special rules chosen on top of the mode, in the order chosen. */
	rules: readonly StackedPick[];
	restrictions: StorytellerRestrictions;
	data: GameData;
	loaded: LoadedScript;
	/** The Storyteller's Role Recycling choice for a draft mode. */
	roleRecycling?: boolean;
	/** The Storyteller's Jinxed pairs choice for a draft mode. */
	jinxedPairs?: JinxedPairs;
	/** The Storyteller's Ivory draft choice for a draft mode. */
	ivoryDraft?: boolean;
	/** The Storyteller's Marionette choice for a draft mode. */
	marionette?: boolean;
	/** The Storyteller's Don't mix types choice for a draft mode. */
	oneTypePerOffer?: boolean;
	/** The Storyteller's Deal needed characters choice for a draft mode. */
	dealsRequired?: boolean;
	/** Creates and saves the game with the mode's script. */
	create: (script: Script) => Promise<G>;
}

/**
 * A mode's script with the chosen rules (`mode` is the mode with its rules folded in,
 * `withRules`): the combined pool's script, with the mode's and each rule's own lines added to
 * the script's Bootlegger lines so they show where a script's rules do. New game's preview
 * shows the same script before the game starts.
 */
export function rulesScript(
	mode: GameMode,
	script: Script,
	scriptCharacters: LoadedScript['characters'],
	data: GameData,
	restrictions: StorytellerRestrictions
): Script {
	const out = modeScript(mode, script, scriptCharacters, data.characters, restrictions);
	const lines = mode.setup.text ?? [];
	if (!lines.length) return out;
	const meta = out.meta ?? { name: '' };
	return { ...out, meta: { ...meta, bootlegger: [...(meta.bootlegger ?? []), ...lines] } };
}

/**
 * Starts a game in a mode: the game is created with the mode's script (its pool, less banned
 * and restricted characters, plus those it always puts on the script), the mode and the modes
 * stacked on it are kept beside the game on this device, and the special rules go in the game. A campaign mode (Flesh and Bone) also
 * starts its campaign, with this as its first game.
 */
export async function startInMode<G extends Started>(input: StartInput<G>): Promise<G> {
	const base = findMode(input.modeId) ?? STANDARD;
	const mode = withRules(base, input.rules);
	const script = rulesScript(
		mode,
		toScript(input.loaded),
		input.loaded.characters,
		input.data,
		input.restrictions
	);
	const open = await input.create(script);
	const { stacked, special } = splitPicks(input.rules);
	await keepRules(open, special);
	writeGameMode(open.game.gameId, {
		modeId: base.id,
		stacked,
		restrictions: input.restrictions,
		...(input.roleRecycling !== undefined ? { roleRecycling: input.roleRecycling } : {}),
		...(input.jinxedPairs !== undefined ? { jinxedPairs: input.jinxedPairs } : {}),
		...(input.ivoryDraft !== undefined ? { ivoryDraft: input.ivoryDraft } : {}),
		...(input.marionette !== undefined ? { marionette: input.marionette } : {}),
		...(input.oneTypePerOffer !== undefined ? { oneTypePerOffer: input.oneTypePerOffer } : {}),
		...(input.dealsRequired !== undefined ? { dealsRequired: input.dealsRequired } : {})
	});
	seedInPlay(open.game.gameId, open.game.seating.length, inPlayFor(mode));
	if (campaignRule(mode))
		saveCampaign({
			campaignId: crypto.randomUUID(),
			modeId: base.id,
			restrictions: input.restrictions,
			games: [{ gameId: open.game.gameId, eliminated: [], script: open.game.script }],
			createdAt: Date.now()
		});
	return open;
}

/**
 * Where a new game opens: Character selection, Standard too (Trevor, 2026-10-23), where Game
 * settings, special rules and a rule's hidden characters are chosen. A mode that doesn't use the
 * bag (Sushi Buffet, Whale Buffet) goes on from there to its draft (Trevor, 2026-10-29).
 */
export function setupHref(gameId: GameId): ResolvedPathname {
	return resolve('/game/[gameId]/setup', { gameId });
}

interface TownsInput<G> {
	modeId: string;
	rules: readonly StackedPick[];
	restrictions: StorytellerRestrictions;
	data: GameData;
	/** One script per town. */
	scripts: LoadedScript[];
	/** Players per town. */
	sizes: number[];
	create: (script: Script, players: number) => Promise<G>;
}

/**
 * Starts a game of several towns: one saved game per town, tied together by a town group.
 * Returns the group's id.
 */
export async function startTowns<G extends Started>(input: TownsInput<G>): Promise<string> {
	const base = findMode(input.modeId) ?? STANDARD;
	const mode = withRules(base, input.rules);
	const gameIds: GameId[] = [];
	for (const [i, loaded] of input.scripts.entries()) {
		const script = rulesScript(
			mode,
			toScript(loaded),
			loaded.characters,
			input.data,
			input.restrictions
		);
		const open = await input.create(script, input.sizes[i] ?? input.sizes[0]);
		const { stacked, special } = splitPicks(input.rules);
		await keepRules(open, special);
		writeGameMode(open.game.gameId, { modeId: base.id, stacked, restrictions: input.restrictions });
		gameIds.push(open.game.gameId);
	}
	const groupId = crypto.randomUUID();
	saveTownGroup({ groupId, modeId: base.id, gameIds, createdAt: Date.now() });
	return groupId;
}

interface ContinueInput<G> {
	campaign: Campaign;
	/** The saved version of the campaign's script to play with. */
	script: Script;
	/**
	 * The campaign's current game, whose player names and special rules carry over; absent if
	 * deleted.
	 */
	latest?: {
		game: {
			gameId: GameId;
			seating: readonly string[];
			seats: Record<string, { playerName?: string }>;
			rules?: readonly GameRule[];
		};
	};
	create: (script: Script) => Promise<G>;
}

/**
 * The next game of an ongoing campaign, started from New game with one of its saved script
 * versions (Trevor, 2026-10-18: "if an on-going campaign, prompt which script you want to
 * use"). Named as the campaign page names its next game; the same players carry over.
 */
export async function continueCampaign<
	G extends Started & {
		game: { seating: readonly string[] };
		run: (command: { type: 'RenameSeat'; seatId: string; playerName: string }) => unknown;
	}
>(input: ContinueInput<G>, name: (first: string, number: number) => string): Promise<G> {
	const { campaign } = input;
	const first = campaign.games[0]?.script?.meta?.name ?? input.script.meta?.name ?? '';
	const open = await input.create({
		...input.script,
		meta: { ...input.script.meta, name: name(first, campaign.games.length + 1) }
	});
	for (const [i, seatId] of (input.latest?.game.seating ?? []).entries()) {
		const playerName = input.latest?.game.seats[seatId]?.playerName;
		const to = open.game.seating[i];
		if (playerName && to) open.run({ type: 'RenameSeat', seatId: to, playerName });
	}
	// The stacked modes carry over from the campaign's first game, the special rules from the
	// game before.
	await keepRules(open, keptSpecialRules(input.latest?.game.rules));
	writeGameMode(open.game.gameId, {
		modeId: campaign.modeId,
		stacked: readGameMode(campaign.games[0]?.gameId ?? '')?.stacked ?? [],
		restrictions: campaign.restrictions
	});
	saveCampaign({
		...campaign,
		games: [
			...campaign.games,
			{ gameId: open.game.gameId, eliminated: [], script: open.game.script }
		]
	});
	return open;
}
