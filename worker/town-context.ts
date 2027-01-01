/**
 * The room's sockets and storage as one of its towns has them (core/sync/room-game-towns.ts), for
 * the modules that act on one game: they send to the devices in that town and keep what is that
 * game's under the same names as in any room, and it lands apart from the other towns'.
 */
import { inTown, withTown } from '../src/lib/core/sync/room-game-towns.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import type { Attachment } from './room-sockets.ts';

/** What the room keeps once for each game, by key or by the start of it. */
const OF_A_GAME = [
	'script',
	'grimoire',
	'reveal',
	'night-grimoire:',
	'shared-log',
	'shared-entry:',
	'shared-desk:',
	'ledger-game'
];
const isOfAGame = (key: string) =>
	OF_A_GAME.some((name) => key === name || (name.endsWith(':') && key.startsWith(name)));

/** Where a town past the first keeps what is its own. */
export const townPrefix = (town: number): string => `town-${town}:`;

/** The room itself, behind each town's. */
const wholes = new WeakMap<DurableObjectState, DurableObjectState>();
const towns = new WeakMap<DurableObjectState, Map<number, DurableObjectState>>();
const numbers = new WeakMap<DurableObjectState, number>();

/** Everyone's sockets, whichever town's are asked for. */
export const wholeContext = (ctx: DurableObjectState): DurableObjectState => wholes.get(ctx) ?? ctx;

/** The town `ctx` is, in a room with several. */
export const townOfContext = (ctx: DurableObjectState): number | undefined => numbers.get(ctx);

/** The town a socket hears: a player's own, the one a Storyteller has open, the first's for a display. */
export function socketTown(who: Attachment): number | undefined {
	if (who.role === 'player' || who.role === 'host') return who.inTown ?? 0;
	// Who waits, a stream's page or the call's computer is in none of them.
	return who.role === 'town' || who.role === 'admin' ? 0 : undefined;
}

/** The room as `town` has it. The same object each time, as some modules remember it. */
export function townContext(ctx: DurableObjectState, town: number): DurableObjectState {
	const whole = wholeContext(ctx);
	const known = towns.get(whole) ?? new Map<number, DurableObjectState>();
	towns.set(whole, known);
	const before = known.get(town);
	if (before) return before;
	const storage = townStorage(whole.storage, town);
	const getWebSockets = (tag?: string) =>
		whole.getWebSockets(tag).filter((ws) => {
			const who = ws.deserializeAttachment() as Attachment | null;
			const at = who && socketTown(who);
			return at === undefined || at === null || at === town;
		});
	const own = over(whole, { storage, getWebSockets });
	wholes.set(own, whole);
	numbers.set(own, town);
	known.set(town, own);
	return own;
}

/** `thing` with some of it replaced; its own methods still run on it. */
function over<T extends object>(thing: T, replaced: Partial<T>): T {
	return new Proxy(thing, {
		get(target, name) {
			if (name in replaced) return replaced[name as keyof T];
			const value: unknown = Reflect.get(target, name, target);
			return typeof value === 'function' ? value.bind(target) : value;
		}
	});
}

function townStorage(storage: DurableObjectStorage, town: number): DurableObjectStorage {
	const prefix = townPrefix(town);
	const own = (key: string) => (town && isOfAGame(key) ? prefix + key : key);
	const replaced = {
		async get(key: string) {
			const value = await storage.get(own(key));
			return key === 'room' && value ? inTown(value as RoomState, town) : value;
		},
		async put(key: string | Record<string, unknown>, value?: unknown) {
			if (typeof key !== 'string') {
				const all = Object.entries(key).map(([name, one]) => [own(name), one]);
				return storage.put(Object.fromEntries(all) as Record<string, unknown>);
			}
			if (key !== 'room') return storage.put(own(key), value);
			const whole = await storage.get<RoomState>('room');
			if (whole) await storage.put('room', withTown(whole, town, value as RoomState));
		},
		delete(key: string | string[]) {
			return typeof key === 'string' ? storage.delete(own(key)) : storage.delete(key.map(own));
		},
		async list({ prefix: start = '', ...options }: DurableObjectListOptions = {}) {
			const found = await storage.list({ ...options, prefix: own(start) });
			const cut = own(start).length - start.length;
			return new Map([...found].map(([key, value]) => [key.slice(cut), value]));
		}
	};
	return over(storage, replaced as unknown as Partial<DurableObjectStorage>);
}
