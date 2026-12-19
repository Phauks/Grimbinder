import {
	B,
	byToken,
	CHARACTERS,
	COUNT,
	NUM,
	obj,
	oneOf,
	opt,
	optObj,
	ownWords,
	type SpecValue,
	STR,
	TOKEN,
	typeOf,
	typesOf
} from '../field-spec.ts';
import { ALIGNMENTS, CHARACTER_TYPES } from '../types.ts';
import { specPart, type PartValue, partWords } from './part.ts';

const TYPES = typesOf(CHARACTER_TYPES);

/**
 * `of`: `self`, or a label of this character's tokens whose seat is the centre; `ofType`:
 * centre on seats whose true character has, or may register as, this type instead. `type`,
 * `alignment`: only seats of this type or alignment count as neighbours, others are skipped;
 * `alive`: skip dead players; `both`: fits only while both neighbours fit the rule's other
 * conditions.
 */
const NEIGHBOUR = obj({
	of: STR,
	ofType: opt(typeOf(CHARACTER_TYPES)),
	type: opt(typeOf(CHARACTER_TYPES)),
	alignment: opt(oneOf(ALIGNMENTS)),
	alive: opt(B),
	both: opt(B)
});
export type NeighbourRule = SpecValue<typeof NEIGHBOUR>;

/**
 * A pick that must differ from earlier ones: `by` the `player`, or by the player's character
 * `type` at the time; `from` `last-night` (the picks made last night), `previous` (the latest
 * pick, however many nights back) or `every` (every earlier pick).
 */
const DIFFERS_FROM = obj({
	by: oneOf(['player', 'type']),
	from: oneOf(['last-night', 'previous', 'every'])
});
export type DiffersFrom = SpecValue<typeof DIFFERS_FROM>;

const TARGET = optObj({
	seat: oneOf(['self', 'other', 'any']),
	types: TYPES,
	shown: TYPES,
	characters: CHARACTERS,
	alignment: oneOf([...ALIGNMENTS, 'same', 'opposite']),
	sameAlignmentAs: TOKEN,
	alignmentCounts: optObj({ good: NUM, evil: NUM }),
	maxPlaced: COUNT,
	life: oneOf(['alive', 'dead']),
	neighbour: NEIGHBOUR,
	withLabel: TOKEN,
	notWithLabel: TOKEN,
	global: B,
	minOwners: NUM,
	differsFrom: DIFFERS_FROM,
	info: B,
	note: ownWords(STR),
	ambiguous: ownWords(STR)
});
export type TargetRule = SpecValue<typeof TARGET>;

/**
 * Where each reminder token may go (Trevor, 2026-10-16: show valid targets for every token,
 * e.g. the Vigormortis's "Has Ability" only on a Minion it killed): one rule per
 * reminder label. Official characters' rules
 * were read from each character's wiki page (its How to Run section and ability) and
 * paraphrased: `note` is our own summary, never wiki prose. `ambiguous` records what the wiki
 * leaves open, for Trevor to decide.
 *
 * A rule constrains the seat the token goes on, at the moment it is placed:
 * - `seat`: `self` only the character's own seat, `other` never it, `any` either. A token
 *   with nowhere else to go sits on its own character (Trevor, 2026-10-23: "all tokens go on
 *   character, if you cant figure, just say self");
 * - `types` / `characters`: the target's true character type, or true character;
 * - `shown`: the type of the character token the target was dealt, which may not be their
 *   true character (the Drunk is dealt a Townsfolk);
 * - `alignment`: `good`/`evil`, or `same`/`opposite` to the character's player;
 * - `sameAlignmentAs`: shares an alignment with a seat already carrying another copy of the
 *   character's token with this label (the Revolutionary's second Aligned goes on a player of
 *   the first one's alignment);
 * - `alignmentCounts`: at most this many copies of the token on players of each alignment
 *   (the Noble's three: two good, one evil);
 * - `maxPlaced`: at most this many copies of the token on players at once (the Goon's Drunk,
 *   which goes on a chooser only while nobody carries it);
 * - `life`: whether the target is alive or dead when the token goes down;
 * - `neighbour`: the nearest seat each way from the character's own seat (`of: 'self'`)
 *   or from the seat carrying another of its tokens (`of: <label>`), or from a seat whose
 *   true character type is, or may register as, `ofType` (the Marionette sits next to the
 *   Demon, or a Recluse registering as it). `type` and `alignment` skip seats of other types
 *   or alignments (the No Dashii's nearest Townsfolk; the Marionette's nearest good player);
 *   `alive` skips the dead; `both` fits only while both neighbours fit the rule (the Tea
 *   Lady's);
 * - `withLabel` / `notWithLabel`: must share, or must not share, a seat with another of
 *   the character's tokens (the Washerwoman's Wrong is never on her Townsfolk);
 * - `global`: the token marks the game, never a player (a Fabled's or Loric's own tokens);
 * - `differsFrom`: the pick must differ from earlier picks of the same token, read in the
 *   order the game's log made them (M90): `by: player`, never an earlier pick's player;
 *   `by: type`, never a player of an earlier pick's character type as it was then.
 *   `from: last-night`, last night's picks (the Devil's Advocate, Exorcist); `previous`,
 *   the latest pick however long ago (the Balloonist); `every`, all of them (the Bounty
 *   Hunter);
 * - `minOwners`: the token exists only while this many seats hold the character (the
 *   Village Idiot's Drunk, with 2 or more Village Idiots);
 * - `info`: the token marks what the character's information showed. While the character
 *   is drunk or poisoned (or is really the Drunk, Lunatic or Marionette) that information
 *   can be false, so any seat fits (Trevor, 2026-10-18: a drunk Librarian can see anyone).
 *
 * Every rule's `types` and `good`/`evil` `alignment` also accept what a player may register
 * as (the Recluse as an evil Minion or Demon, the Spy as a good Townsfolk or Outsider): the
 * Preacher may choose a Recluse (Trevor, 2026-10-27).
 *
 * The checks only suggest and warn (`rules/reminders/reminder-targets.ts`); the Storyteller can put
 * any token anywhere.
 */
export const reminderTargets = partWords(
	specPart(
		'tokens',
		'Where its reminders go',
		'Where each of its reminder tokens may go, by label.',
		byToken(TARGET)
	),
	{
		'*.seat': {
			label: 'Whose seat',
			names: {
				self: 'Its own',
				other: 'Never its own',
				any: 'Any'
			}
		},
		'*.types': {
			label: 'Only these types'
		},
		'*.shown': {
			label: 'Dealt a token of type'
		},
		'*.characters': {
			label: 'Only these characters'
		},
		'*.alignment': {
			label: 'Only this alignment',
			names: {
				same: 'Its own alignment',
				opposite: 'The other alignment'
			}
		},
		'*.sameAlignmentAs': {
			label: 'Same alignment as the player with'
		},
		'*.alignmentCounts': {
			label: 'At most, by alignment'
		},
		'*.alignmentCounts.good': {
			label: 'On good players'
		},
		'*.alignmentCounts.evil': {
			label: 'On evil players'
		},
		'*.maxPlaced': {
			label: 'At most this many at once'
		},
		'*.life': {
			label: 'Only on players who are',
			names: {
				alive: 'Alive',
				dead: 'Dead'
			}
		},
		'*.neighbour': {
			label: 'A neighbour'
		},
		'*.neighbour.of': {
			label: 'Of',
			about: 'self, or the player with one of its reminders.'
		},
		'*.neighbour.ofType': {
			label: 'Of players of type'
		},
		'*.neighbour.type': {
			label: 'Only neighbours of type'
		},
		'*.neighbour.alignment': {
			label: 'Only neighbours of alignment'
		},
		'*.neighbour.alive': {
			label: 'Skip dead players'
		},
		'*.neighbour.both': {
			label: 'Both neighbours must fit'
		},
		'*.withLabel': {
			label: 'Only with'
		},
		'*.notWithLabel': {
			label: 'Never with'
		},
		'*.global': {
			label: 'Marks the game, not a player'
		},
		'*.minOwners': {
			label: 'Only with this many players of it'
		},
		'*.differsFrom': {
			label: 'Different from earlier picks'
		},
		'*.differsFrom.by': {
			label: 'Different',
			names: {
				player: 'Another player',
				type: 'Another character type'
			}
		},
		'*.differsFrom.from': {
			label: 'From',
			names: {
				'last-night': "Last night's pick",
				previous: 'The previous pick',
				every: 'Every earlier pick'
			}
		},
		'*.info': {
			label: 'Marks what its information showed'
		}
	}
);

export type ReminderTargets = PartValue<typeof reminderTargets>;
