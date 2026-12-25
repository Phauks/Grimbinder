/**
 * The demo game the Features page opens (plan M95, Trevor 2026-12-16: "see a game in progress
 * without having to figure out how to set it all up"): Trouble Brewing with eight players,
 * played to the middle of day 2, then a copy played on to the end. It is a list of the
 * engine's own commands, so it is saved, opened and changed like any other game.
 */
import type { CharacterId, ReminderLabel } from '#lib/core/data/index.ts';
import type { Command } from '#lib/core/engine/index.ts';
import type { EndReason } from '#lib/core/rules/game-end/end-reason.ts';
import type { Game, SeatId } from '#lib/core/model/index.ts';
import type { GuessResult } from '#lib/core/sync/room-guesses.ts';

/** The edition the demo game plays. */
export const DEMO_EDITION = 'tb';

interface DemoSeat {
	name: string;
	characterId: CharacterId;
	/** The character this player thinks they are (a Drunk's token). */
	shows?: CharacterId;
}

/** Who sits where, clockwise from the top. */
export const DEMO_SEATS: readonly DemoSeat[] = [
	{ name: 'Ana', characterId: 'washerwoman' },
	{ name: 'Ben', characterId: 'empath' },
	{ name: 'Cat', characterId: 'fortuneteller' },
	{ name: 'Dev', characterId: 'drunk', shows: 'monk' },
	{ name: 'Eve', characterId: 'slayer' },
	{ name: 'Fay', characterId: 'poisoner' },
	{ name: 'Gus', characterId: 'imp' },
	{ name: 'Hal', characterId: 'virgin' }
];

/** How the finished copy ends: the Slayer shoots the Imp on day 3. */
export const DEMO_END: { winner: 'good'; reason: EndReason } = {
	winner: 'good',
	reason: 'demon-dead'
};

/** What people watching the finished copy guessed, each pick by its seat's place in the list. */
const DEMO_GUESSES = [
	{ name: 'Mina', picks: [5, 6], lead: 6, day: 1 },
	{ name: 'Theo', picks: [5, 6], lead: 5, day: 2 },
	{ name: 'Casey', picks: [3, 6], lead: 6, day: 2 }
];

export function demoGuesses(seats: readonly SeatId[]): GuessResult[] {
	return DEMO_GUESSES.map(({ name, picks, lead, day }) => ({
		name,
		picks: picks.map((i) => seats[i]),
		lead: seats[lead],
		since: { kind: 'day', number: day }
	}));
}

const reminder = (characterId: CharacterId, label: ReminderLabel) => ({ characterId, label });

/** One step of the demo game: a command, or one made from the game as it stands. */
export type DemoStep = Command | ((game: Game) => Command);

/** Records who voted on today's last nomination. */
const votes =
	(voters: SeatId[]): DemoStep =>
	(game) => {
		const nomination = game.today.entries.findLast((e) => e.kind === 'nomination');
		return { type: 'RecordVotes', entryId: nomination?.entryId ?? '', voters };
	};

/**
 * The steps that play the demo game from its empty seats (`seats`, in seating order):
 * `day2` stops with a nomination on day 2; `over` plays on until the Imp dies on day 3. The
 * game ends on the device, not in the log (`endedGames`), with `DEMO_END`.
 */
export function demoGameSteps(seats: readonly SeatId[], upTo: 'day2' | 'over'): DemoStep[] {
	const at = (characterId: CharacterId): SeatId => {
		const index = DEMO_SEATS.findIndex((s) => s.characterId === characterId);
		return seats[index];
	};
	const steps: DemoStep[] = DEMO_SEATS.flatMap(({ name, characterId, shows }, i): Command[] => [
		{ type: 'RenameSeat', seatId: seats[i], playerName: name },
		shows
			? { type: 'AssignCharacter', seatId: seats[i], characterId: shows, alignment: 'good' }
			: { type: 'AssignCharacter', seatId: seats[i], characterId },
		...(shows
			? [
					{
						type: 'AddReminder',
						seatId: seats[i],
						reminder: reminder(characterId, 'Is The Drunk')
					} satisfies Command
				]
			: [])
	]);
	steps.push(
		{ type: 'SetBluffs', set: 0, characterIds: ['chef', 'ravenkeeper', 'mayor'] },
		{
			type: 'AddReminder',
			seatId: at('washerwoman'),
			reminder: reminder('fortuneteller', 'Red Herring')
		},
		// The first night.
		{ type: 'AddReminder', seatId: at('slayer'), reminder: reminder('poisoner', 'Poisoned') },
		{
			type: 'RecordNightInfo',
			seatId: at('washerwoman'),
			characterId: 'washerwoman',
			text: 'Eve or Hal is the Slayer',
			reminders: [
				{ seatId: at('slayer'), reminder: reminder('washerwoman', 'Townsfolk') },
				{ seatId: at('virgin'), reminder: reminder('washerwoman', 'Wrong') }
			]
		},
		{ type: 'RecordNightInfo', seatId: at('empath'), characterId: 'empath', text: '0' },
		{
			type: 'RecordNightInfo',
			seatId: at('fortuneteller'),
			characterId: 'fortuneteller',
			text: 'Fay and Gus: Yes'
		},
		{ type: 'SetSeatNote', seatId: at('imp'), title: 'Claims', text: 'Chef, 0', hidden: false },
		{
			type: 'SetGameNote',
			title: 'Bluffs',
			text: 'Gus was shown Chef, Ravenkeeper and Mayor.',
			hidden: false
		},
		// Day 1: Gus nominates Hal, the Virgin, and Hal is executed.
		{ type: 'NewDay' },
		{ type: 'Nominate', nominator: at('imp'), nominee: at('virgin') },
		votes([at('imp'), at('poisoner'), at('washerwoman'), at('fortuneteller'), at('slayer')]),
		{ type: 'AddReminder', seatId: at('virgin'), reminder: reminder('virgin', 'No Ability') },
		{ type: 'Execute', seatId: at('virgin') },
		// The second night: the Poisoner picks Cat and the Imp kills Ben.
		{ type: 'Dusk' },
		{
			type: 'AddReminder',
			seatId: at('fortuneteller'),
			reminder: reminder('poisoner', 'Poisoned')
		},
		{ type: 'SetDead', seatId: at('empath'), dead: true, cause: 'demon' },
		{ type: 'AddReminder', seatId: at('empath'), reminder: reminder('imp', 'Dead') },
		// Day 2, under way: Eve had too few votes, Ana has nominated Fay.
		{ type: 'NewDay' },
		{ type: 'Nominate', nominator: at('drunk'), nominee: at('slayer') },
		votes([at('drunk'), at('imp')]),
		{ type: 'Nominate', nominator: at('washerwoman'), nominee: at('poisoner') }
	);
	if (upTo === 'day2') return steps;
	return [
		...steps,
		// Fay is executed; that night the Imp kills Cat; on day 3 Eve shoots Gus.
		votes([at('washerwoman'), at('fortuneteller'), at('drunk'), at('slayer'), at('imp')]),
		{ type: 'Execute', seatId: at('poisoner') },
		{ type: 'Dusk' },
		{ type: 'SetDead', seatId: at('fortuneteller'), dead: true, cause: 'demon' },
		{ type: 'AddReminder', seatId: at('fortuneteller'), reminder: reminder('imp', 'Dead') },
		{ type: 'NewDay' },
		{ type: 'UseAbility', seatId: at('slayer'), characterId: 'slayer', on: at('imp') },
		{ type: 'SetDead', seatId: at('imp'), dead: true, cause: 'slayer', day: true }
	];
}
