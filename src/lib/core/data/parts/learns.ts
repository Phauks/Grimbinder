import {
	B,
	CHARACTERS,
	NUM,
	obj,
	oneOf,
	opt,
	optObj,
	presetName,
	TOKEN,
	typeOf,
	typesOf
} from '../field-spec.ts';
import {
	ALIGNMENTS,
	CHARACTER_TYPES,
	type Alignment,
	type CharacterId,
	type CharacterType,
	type ReminderLabel
} from '../types.ts';
import type { Issues } from '../validate.ts';
import { presetTable } from '../presets.ts';
import { specPart, partWords } from './part.ts';

/**
 * The building blocks (M60, M78): an answer over a group of players.
 * - `count`: how many players match, among the waking player's alive neighbours
 *   (`scope: 'alive-neighbours'`), the pairs of neighbours who both match
 *   (`'neighbour-pairs'`), everyone, or each `choose` players chosen;
 * - `players`: `choose` players shown, `matching` of them matching (all when left out);
 * - `any-of`: yes when any of `choose` chosen players matches;
 * - `character`: a player's character. With `choose: 1`, one player who matches (any player
 *   when nobody matching is named); with `choose: 2`, one who matches and anyone else, shown
 *   which is which; `noneWhenAbsent` lets it learn nobody matches;
 * - `same`: yes when the `choose` chosen players are all one alignment;
 * - `alignment`: the alignment of the `choose` chosen player;
 * - `direction`: whether the closest player who matches sits clockwise or anticlockwise,
 *   counting dead players' seats;
 * - `distance`: the fewest steps round the circle from a player who matches to one of the
 *   `to` character types;
 * - `storyteller`: `choose` players the Storyteller picks by their own judgement, so any
 *   player is valid.
 * A player matches when they register as every one of `alignment`, `types` and `woke`
 * (woke tonight by their own ability) that is given, or carry this character's `token`. The
 * players chosen or shown are the other players (with `self`, the waking player too), only
 * ones who register as alive with `alive`.
 *
 * The official names below that are such an answer are presets that expand to it (`PRESETS`);
 * the two left are worked out one by one, each for a single character:
 * - `demon-in-pair`: two players, one of them the Demon; with more than one Demon, the one
 *   whose kill this player's death is recorded as (Sage);
 * - `type-differs-from-token`: one player whose character type differs from that of the
 *   player carrying `token`, the last one shown (Balloonist).
 * `reminders` are the tokens to place: `target` on the shown character's player, `other` on the
 * second player, `each` on every player tapped.
 */
const LEARNS_BLOCKS = [
	'count',
	'players',
	'any-of',
	'character',
	'same',
	'alignment',
	'direction',
	'distance',
	'storyteller'
] as const;
export const LEARNS_MEASURES = [
	...LEARNS_BLOCKS,
	'pair-of-type',
	'evil-pairs',
	'evil-alive-neighbours',
	'demon-minion-steps',
	'demon-or-token',
	'good-player',
	'one-evil-of-three',
	'same-alignment',
	'demon-in-pair',
	'character-of',
	'not-demon-pair',
	'evil-player',
	'demon-player',
	'closest-evil-direction',
	'chosen-alignment',
	'type-differs-from-token',
	'woke-tonight',
	'storyteller-pick'
] as const;
const LEARNS_SCOPES = ['alive-neighbours', 'neighbour-pairs', 'everyone'] as const;
type LearnsMeasure = (typeof LEARNS_MEASURES)[number];
/** A building block. */
export type LearnsBlock = (typeof LEARNS_BLOCKS)[number];
export const isLearnsBlock = (measure: LearnsMeasure): measure is LearnsBlock =>
	(LEARNS_BLOCKS as readonly string[]).includes(measure);
/** The blocks that need who matches. */
const MATCHING_BLOCKS: readonly LearnsBlock[] = [
	'count',
	'players',
	'any-of',
	'direction',
	'distance'
];
/** The blocks with no players chosen. */
const UNCHOSEN_BLOCKS: readonly LearnsBlock[] = ['count', 'direction', 'distance'];

/** The official names that are a building block, and the block each expands to. */
const PRESETS = presetTable<Exclude<LearnsMeasure, LearnsBlock>, unknown, Omit<Learns, 'preset'>>({
	'evil-alive-neighbours': { measure: 'count', scope: 'alive-neighbours', alignment: 'evil' },
	'evil-pairs': { measure: 'count', scope: 'neighbour-pairs', alignment: 'evil' },
	'woke-tonight': { measure: 'count', choose: 2, alive: true, woke: true },
	'good-player': { measure: 'players', choose: 1, alignment: 'good' },
	'evil-player': { measure: 'players', choose: 1, alignment: 'evil' },
	'demon-player': { measure: 'players', choose: 1, types: ['demon'] },
	'one-evil-of-three': { measure: 'players', choose: 3, matching: 1, alignment: 'evil' },
	'not-demon-pair': { measure: 'players', choose: 2, matching: 0, types: ['demon'] },
	'demon-or-token': { measure: 'any-of', choose: 2, self: true, types: ['demon'] },
	'character-of': { measure: 'character', choose: 1 },
	'pair-of-type': { measure: 'character', choose: 2 },
	'same-alignment': { measure: 'same', choose: 2 },
	'chosen-alignment': { measure: 'alignment', choose: 1, self: true },
	'closest-evil-direction': { measure: 'direction', alignment: 'evil' },
	'demon-minion-steps': { measure: 'distance', types: ['demon'], to: ['minion'] },
	'storyteller-pick': { measure: 'storyteller', choose: 1 },
	'demon-in-pair': {
		measure: 'players',
		choose: 2,
		matching: 1,
		atLeast: true,
		types: ['demon'],
		killer: true
	},
	'type-differs-from-token': { measure: 'players', choose: 1 }
});

export interface Learns {
	measure: LearnsMeasure;
	/** The official name this block was written as (`PRESETS`). */
	preset?: LearnsMeasure;
	/** For a block: where it looks; everyone when left out. */
	scope?: (typeof LEARNS_SCOPES)[number];
	/** For a block: how many players are chosen or shown. */
	choose?: number;
	/** For `players`: how many of them match; all when left out. */
	matching?: number;
	/** For `players`: at least `matching` of them match (the Sage's pair may be two Demons). */
	atLeast?: true;
	/**
	 * For a block: only players whose character the waking player's death is recorded as, when
	 * any match (the Demon that killed the Sage, with more than one in play).
	 */
	killer?: true;
	/**
	 * For a block: players whose type differs from those of the players last shown, who carry
	 * this reminder (the Balloonist's "Seen").
	 */
	differsFromToken?: ReminderLabel;
	/** For a block: only players who woke tonight by their own ability match. */
	woke?: true;
	/** For `distance`: the character types it counts the steps to. */
	to?: readonly CharacterType[];
	token?: ReminderLabel;
	noneWhenAbsent?: boolean;
	/** For a block: the waking player may be the one (the Ravenkeeper "any player"). */
	self?: true;
	/** For a block: only alive players (the King's "alive character"). */
	alive?: true;
	/** For a block: who matches. */
	types?: readonly CharacterType[];
	/** For a block: never a player who is one of these characters (the Medium's plain Villagers). */
	notCharacters?: readonly CharacterId[];
	/** For `any-of`: a living neighbour of a chosen player counts too (the Psychic Detective). */
	neighbours?: true;
	alignment?: Alignment;
	reminders?: { target?: ReminderLabel; other?: ReminderLabel; each?: ReminderLabel };
}

/** First-night information the Storyteller picks from the truthful options (the Chef). */
export const learns = partWords(
	specPart(
		'night',
		'First-night information',
		'First-night information the Storyteller picks from the truthful options.',
		obj({
			measure: oneOf(LEARNS_MEASURES),
			type: opt(typeOf(CHARACTER_TYPES)),
			token: opt(TOKEN),
			noneWhenAbsent: opt(B),
			self: opt(B),
			alive: opt(B),
			types: opt(typesOf(CHARACTER_TYPES)),
			alignment: opt(oneOf(ALIGNMENTS)),
			reminders: opt(optObj({ target: TOKEN, other: TOKEN, each: TOKEN })),
			scope: opt(oneOf(LEARNS_SCOPES)),
			choose: opt(NUM),
			matching: opt(NUM),
			woke: opt(B),
			to: opt(typesOf(CHARACTER_TYPES)),
			atLeast: opt(B),
			killer: opt(B),
			differsFromToken: opt(TOKEN),
			notCharacters: opt(CHARACTERS),
			neighbours: opt(B),
			preset: opt(presetName(PRESETS.names))
		}),
		(value, path, issues): Learns | undefined => {
			const before = issues.list.length;
			const { measure, type, token, types, alignment, scope, choose, matching, to } = value;
			if (measure === 'pair-of-type' && !type) issues.add(`${path}.type`, 'missing');
			if ((measure === 'demon-or-token' || measure === 'type-differs-from-token') && !token) {
				issues.add(`${path}.token`, 'missing');
			}
			const out: Learns = PRESETS.has(measure) ? PRESETS.expand(measure, value) : { measure };
			const block = out.measure;
			// The Balloonist's token marks who was shown, which the players shown now must differ from.
			if (token && measure === 'type-differs-from-token') out.differsFromToken = token;
			else if (token) out.token = token;
			if (value.differsFromToken) out.differsFromToken = value.differsFromToken;
			if (value.killer) out.killer = true;
			if (value.atLeast) {
				if (block !== 'players') issues.add(`${path}.atLeast`, 'only `players` takes it');
				else out.atLeast = true;
			}
			if (value.noneWhenAbsent !== undefined) out.noneWhenAbsent = value.noneWhenAbsent;
			if (type) {
				if (measure !== 'pair-of-type') issues.add(`${path}.type`, 'only `pair-of-type` takes it');
				else out.types = [type];
			}
			if (value.self) out.self = true;
			if (value.alive) out.alive = true;
			if (types) out.types = types;
			if (value.notCharacters) out.notCharacters = value.notCharacters;
			if (value.neighbours) {
				if (block !== 'any-of') issues.add(`${path}.neighbours`, 'only `any-of` takes it');
				else out.neighbours = true;
			}
			if (alignment) out.alignment = alignment;
			if (to) {
				if (block !== 'distance') issues.add(`${path}.to`, 'only `distance` takes it');
				else out.to = to;
			}
			if (scope) out.scope = scope;
			if (choose !== undefined) out.choose = choose;
			if (matching !== undefined) out.matching = matching;
			if (value.woke) out.woke = true;
			if (isLearnsBlock(block)) checkBlock(out, path, issues);
			if (value.reminders) out.reminders = value.reminders;
			if (value.preset) {
				if (!isLearnsBlock(measure)) issues.add(`${path}.preset`, 'only a block has one');
				else out.preset = value.preset;
			}
			return issues.list.length > before ? undefined : out;
		}
	),
	{
		measure: {
			label: 'What it learns',
			names: {
				count: 'How many match',
				players: 'Players shown, some matching',
				'any-of': 'Whether any chosen player matches',
				character: 'A player’s character',
				same: 'Whether chosen players share an alignment',
				alignment: 'A chosen player’s alignment',
				direction: 'Which way the closest match sits',
				distance: 'Steps from a match to a type',
				storyteller: 'Players the Storyteller picks',
				'pair-of-type': 'Two players, one of a type',
				'evil-pairs': 'Pairs of evil neighbours',
				'evil-alive-neighbours': 'Evil living neighbours',
				'demon-minion-steps': 'Steps from the {demon_one} to {minion_a}',
				'demon-or-token': 'Whether either is the {demon_one}',
				'good-player': 'A good player',
				'one-evil-of-three': 'Three players, one evil',
				'same-alignment': 'Whether two players share an alignment',
				'demon-in-pair': 'Two players, one the {demon_one}',
				'character-of': 'A chosen player’s character',
				'not-demon-pair': 'Two players, neither the {demon_one}',
				'evil-player': 'An evil player',
				'demon-player': 'The {demon_one}’s player',
				'closest-evil-direction': 'Which way the closest evil player sits',
				'chosen-alignment': 'A chosen player’s alignment',
				'type-differs-from-token': 'A player of another type than the last',
				'woke-tonight': 'How many woke tonight',
				'storyteller-pick': 'A player the Storyteller picks'
			}
		},
		type: {
			label: 'Character type'
		},
		token: {
			label: 'Or carries',
			about: 'A player with this reminder of its own matches too.'
		},
		noneWhenAbsent: {
			label: 'May learn none match'
		},
		self: {
			label: 'May be its own player'
		},
		alive: {
			label: 'Only living players'
		},
		types: {
			label: 'Matching types'
		},
		notCharacters: {
			label: 'Never these characters'
		},
		neighbours: {
			label: 'Or a living neighbour of theirs'
		},
		alignment: {
			label: 'Matching alignment'
		},
		reminders: {
			label: 'Reminders to place'
		},
		'reminders.target': {
			label: 'On the shown player'
		},
		'reminders.other': {
			label: 'On the second player'
		},
		'reminders.each': {
			label: 'On each player tapped'
		},
		scope: {
			label: 'Where it looks',
			names: {
				'alive-neighbours': 'Living neighbours',
				'neighbour-pairs': 'Pairs of neighbours',
				everyone: 'Everyone'
			}
		},
		choose: {
			label: 'Players chosen or shown'
		},
		matching: {
			label: 'How many match',
			about: 'All of them when left empty.'
		},
		woke: {
			label: 'Only players who woke tonight'
		},
		to: {
			label: 'Steps to these types'
		},
		atLeast: {
			label: 'At least that many match'
		},
		killer: {
			label: 'Only the player who killed it',
			about: 'When any match.'
		},
		differsFromToken: {
			label: 'Type differs from',
			about: 'Players whose type differs from those carrying this reminder.'
		}
	}
);

/** What a building block needs to be worked out. */
function checkBlock(learns: Learns, path: string, issues: Issues) {
	const { measure, scope, choose, matching } = learns;
	const near = scope === 'alive-neighbours' || scope === 'neighbour-pairs';
	if (near && choose !== undefined) issues.add(`${path}.choose`, `not with scope \`${scope}\``);
	if (scope && measure !== 'count') issues.add(`${path}.scope`, 'only a `count` takes a scope');
	const unchosen = UNCHOSEN_BLOCKS.includes(measure as LearnsBlock);
	if (!unchosen && !choose) issues.add(`${path}.choose`, 'missing');
	if (unchosen && measure !== 'count' && choose !== undefined)
		issues.add(`${path}.choose`, `not with \`${measure}\``);
	if (measure === 'character' && choose !== undefined && choose > 2)
		issues.add(`${path}.choose`, 'a `character` shows 1 or 2 players');
	if (measure === 'same' && choose !== undefined && choose < 2)
		issues.add(`${path}.choose`, 'a `same` compares 2 or more players');
	if (measure === 'alignment' && choose !== undefined && choose > 1)
		issues.add(`${path}.choose`, 'an `alignment` is of 1 player');
	if (matching !== undefined && measure !== 'players')
		issues.add(`${path}.matching`, 'only `players` takes it');
	if (matching !== undefined && choose !== undefined && matching > choose)
		issues.add(`${path}.matching`, 'more than are shown');
	if (measure === 'distance' && !learns.to) issues.add(`${path}.to`, 'missing');
	const named =
		learns.alignment || learns.types || learns.woke || learns.token || learns.differsFromToken;
	if (!named && MATCHING_BLOCKS.includes(measure as LearnsBlock))
		issues.add(
			path,
			'needs who matches: `alignment`, `types`, `woke`, `token` or `differsFromToken`'
		);
}
