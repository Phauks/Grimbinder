/**
 * Which saved games changed on this device since the account last had them. The stores that keep
 * a game (the save itself, its ending, its shared recap) note it here, and account sync
 * (`sync/games-sync.ts`) reads the list. It is kept on the device, so a change made just before
 * the app closed is still sent. Small and without imports from the engine, as every page loads it.
 */
import type { GameId } from '#lib/core/model/types.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:games-changed:v1';

function read(): Set<GameId> {
	const raw = readStored(KEY);
	return new Set(Array.isArray(raw) ? raw.filter((id) => typeof id === 'string') : []);
}

let changed: Set<GameId> | undefined;
const list = () => (changed ??= read());
const store = () => writeStored(KEY, list().size ? [...list()] : undefined);

/** Games opened since the page loaded: what is kept beside them can change without a save. */
const opened = new Set<GameId>();
const onChange = new Set<() => void>();
const onDelete = new Set<(gameId: GameId) => void>();

export const savedGameChanges = {
	/** The games changed since `settled`. */
	get list(): ReadonlySet<GameId> {
		return list();
	},
	changed(gameId: GameId): void {
		if (!list().has(gameId)) {
			list().add(gameId);
			store();
		}
		for (const tell of onChange) tell();
	},
	/** The game's newest version is on its way to the account. */
	settled(gameId: GameId): void {
		if (list().delete(gameId)) store();
	},
	deleted(gameId: GameId): void {
		opened.delete(gameId);
		this.settled(gameId);
		for (const tell of onDelete) tell(gameId);
	},
	opened(gameId: GameId): void {
		opened.add(gameId);
	},
	get openedGames(): ReadonlySet<GameId> {
		return opened;
	},
	onChange(tell: () => void): void {
		onChange.add(tell);
	},
	onDelete(tell: (gameId: GameId) => void): void {
		onDelete.add(tell);
	}
};
