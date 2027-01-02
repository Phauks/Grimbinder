/**
 * The demo game the Features page opens (plan M95, Trevor 2026-12-16: "see a game in progress
 * without having to figure out how to set it all up"): Last Orders with eight players,
 * played to the middle of day 2, then a copy played on to the end. It is a list of the
 * engine's own commands, so it is saved, opened and changed like any other game.
 */
import {
	loadScript,
	toScript,
	type CharacterId,
	type GameData,
	type ReminderLabel,
	type Script
} from '#lib/core/data/index.ts';
import type { Command } from '#lib/core/engine/index.ts';
import type { EndReason } from '#lib/core/rules/game-end/saved-end-reason.ts';
import { gameScriptJson, gameScripts, type GameFile } from '#lib/core/modes/index.ts';
import type { Game, SeatId } from '#lib/core/model/index.ts';
import type { GuessResult } from '#lib/core/sync/room-guesses.ts';

/** The demo game's script: the first of the game that comes with the app (its `file`). */
export function demoScript(file: GameFile, data: GameData): Script {
	const { script, problems } = loadScript(gameScriptJson(file, gameScripts(file)[0]), data);
	if (!script) throw new Error(problems.map((p) => p.message).join('; '));
	return toScript(script);
}

interface DemoSeat {
	name: string;
	characterId: CharacterId;
	/** The character this player thinks they are (an Impostor's token). */
	shows?: CharacterId;
}

/** Who sits where, clockwise from the top. */
export const DEMO_SEATS: readonly DemoSeat[] = [
	{ name: 'Ana', characterId: 'barkeep' },
	{ name: 'Ben', characterId: 'pianoplayer' },
	{ name: 'Cat', characterId: 'cardreader' },
	{ name: 'Dev', characterId: 'impostor', shows: 'deputy' },
	{ name: 'Eve', characterId: 'gunfighter' },
	{ name: 'Fay', characterId: 'apothecary' },
	{ name: 'Gus', characterId: 'outlaw' },
	{ name: 'Hal', characterId: 'newlywed' }
];

/** The players of the demo's second town, in the same seats. */
export const SECOND_TOWN = ['Ivy', 'Jon', 'Kai', 'Lea', 'Max', 'Nia', 'Oz', 'Pat'];

/** How the finished copy ends: the Gunfighter shoots the Outlaw on day 3. */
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
 * `day2` stops with a nomination on day 2; `over` plays on until the Outlaw dies on day 3. The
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
						reminder: reminder(characterId, 'Is The Impostor')
					} satisfies Command
				]
			: [])
	]);
	steps.push(
		{
			type: 'SetBluffs',
			set: 0,
			characterIds: ['cardcounter', 'telegraphoperator', 'saloonowner']
		},
		{
			type: 'AddReminder',
			seatId: at('barkeep'),
			reminder: reminder('cardreader', 'Red Herring')
		},
		// The first night.
		{ type: 'AddReminder', seatId: at('gunfighter'), reminder: reminder('apothecary', 'Poisoned') },
		{
			type: 'RecordNightInfo',
			seatId: at('barkeep'),
			characterId: 'barkeep',
			text: 'Eve or Hal is the Gunfighter',
			reminders: [
				{ seatId: at('gunfighter'), reminder: reminder('barkeep', 'Citizen') },
				{ seatId: at('newlywed'), reminder: reminder('barkeep', 'Wrong') }
			]
		},
		{ type: 'RecordNightInfo', seatId: at('pianoplayer'), characterId: 'pianoplayer', text: '0' },
		{
			type: 'RecordNightInfo',
			seatId: at('cardreader'),
			characterId: 'cardreader',
			text: 'Fay and Gus: Yes'
		},
		{
			type: 'SetSeatNote',
			seatId: at('outlaw'),
			title: 'Claims',
			text: 'Card Counter, 0',
			hidden: false
		},
		{
			type: 'SetGameNote',
			title: 'Bluffs',
			text: 'Gus was shown Card Counter, Telegraph Operator and Saloon Owner.',
			hidden: false
		},
		// Day 1: Gus nominates Hal, the Newlywed, and Hal is executed.
		{ type: 'NewDay' },
		{ type: 'Nominate', nominator: at('outlaw'), nominee: at('newlywed') },
		votes([at('outlaw'), at('apothecary'), at('barkeep'), at('cardreader'), at('gunfighter')]),
		{ type: 'AddReminder', seatId: at('newlywed'), reminder: reminder('newlywed', 'No Ability') },
		{ type: 'Execute', seatId: at('newlywed') },
		// The second night: the Apothecary picks Cat and the Outlaw kills Ben.
		{ type: 'Dusk' },
		{
			type: 'AddReminder',
			seatId: at('cardreader'),
			reminder: reminder('apothecary', 'Poisoned')
		},
		{ type: 'SetDead', seatId: at('pianoplayer'), dead: true, cause: 'demon' },
		{ type: 'AddReminder', seatId: at('pianoplayer'), reminder: reminder('outlaw', 'Dead') },
		// Day 2, under way: Eve had too few votes, Ana has nominated Fay.
		{ type: 'NewDay' },
		{ type: 'Nominate', nominator: at('impostor'), nominee: at('gunfighter') },
		votes([at('impostor'), at('outlaw')]),
		{ type: 'Nominate', nominator: at('barkeep'), nominee: at('apothecary') }
	);
	if (upTo === 'day2') return steps;
	return [
		...steps,
		// Fay is executed; that night the Outlaw kills Cat; on day 3 Eve shoots Gus.
		votes([at('barkeep'), at('cardreader'), at('impostor'), at('gunfighter'), at('outlaw')]),
		{ type: 'Execute', seatId: at('apothecary') },
		{ type: 'Dusk' },
		{ type: 'SetDead', seatId: at('cardreader'), dead: true, cause: 'demon' },
		{ type: 'AddReminder', seatId: at('cardreader'), reminder: reminder('outlaw', 'Dead') },
		{ type: 'NewDay' },
		{ type: 'UseAbility', seatId: at('gunfighter'), characterId: 'gunfighter', on: at('outlaw') },
		{ type: 'SetDead', seatId: at('outlaw'), dead: true, cause: 'gunfighter', day: true }
	];
}
