/**
 * Characters for a fake Storyteller (scripts/room-bots.ts): the first script of the game that
 * comes with the app, dealt by its player count, with Strangers past 15. Only the room sees them;
 * no rules run on them.
 */
import file from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import type { SeatRole } from '#lib/core/sync/room-roles.ts';

/** The script the bots play. */
export const SCRIPT = file.scripts[0];

const typeOf = new Map(file.characters.map((c) => [c.id, c.team]));
const ofType = (type: string) => SCRIPT.characters.filter((id) => typeOf.get(id) === type);
const outsidersFor: Readonly<Record<string, number>> = file.game.setup.counts.outsider.counts;

const shuffle = <T>(items: T[]) => [...items].sort(() => Math.random() - 0.5);

/** Characters for `seats` players; past 15 the rest are Strangers. */
export function deal(seats: number): SeatRole[] {
	const players = Math.min(Math.max(seats, 5), 15);
	const outsiders = outsidersFor[players];
	const minions = players < 10 ? 1 : players < 13 ? 2 : 3;
	const some = (type: string, count: number, alignment: 'good' | 'evil'): SeatRole[] =>
		shuffle(ofType(type))
			.slice(0, count)
			.map((characterId) => ({ characterId, alignment }));
	const bag = [
		...some('townsfolk', players - outsiders - minions - 1, 'good'),
		...some('outsider', outsiders, 'good'),
		...some('minion', minions, 'evil'),
		...some('demon', 1, 'evil')
	];
	const strangers = ofType('traveller');
	const travellers = Array.from({ length: Math.max(0, seats - 15) }, (_, i) => ({
		characterId: strangers[i % strangers.length],
		alignment: Math.random() < 0.5 ? ('good' as const) : ('evil' as const)
	}));
	return shuffle(bag).slice(0, seats).concat(travellers);
}
