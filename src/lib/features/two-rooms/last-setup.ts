/**
 * The host's last Two Rooms and a Boom setup, kept on this device so the next game starts
 * from it. Anything stored in another shape reads as the rulebook's defaults.
 */
import { defaultSeconds, EXTRA_CARDS, type TwoRoomsSetup } from '#lib/core/two-rooms/two-rooms.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const SETUP_KEY = 'grim-games:two-rooms-setup:v1';

export function readLastSetup(): TwoRoomsSetup {
	const stored = readStored<Partial<TwoRoomsSetup>>(SETUP_KEY);
	const rounds = stored?.rounds === 5 ? 5 : 3;
	const seconds =
		Array.isArray(stored?.seconds) &&
		stored.seconds.length === rounds &&
		stored.seconds.every((s) => Number.isInteger(s))
			? stored.seconds
			: defaultSeconds(rounds);
	const known = new Set(EXTRA_CARDS.map((c) => c.id));
	const extras = Array.isArray(stored?.extras) ? stored.extras.filter((id) => known.has(id)) : [];
	return { rounds, seconds, extras };
}

export function saveLastSetup(setup: TwoRoomsSetup): void {
	writeStored(SETUP_KEY, setup);
}
