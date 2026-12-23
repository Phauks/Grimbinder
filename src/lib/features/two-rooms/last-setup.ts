/**
 * The host's last setup of a game of two rooms, kept on this device for each game so the next
 * one starts from it. Anything stored in another shape, or that the game no longer has, reads as
 * its file's defaults.
 */
import { extraCards, planOf, type RoomsRules } from '#lib/core/two-rooms/rules.ts';
import type { TwoRoomsSetup } from '#lib/core/two-rooms/two-rooms.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const setupKey = (game: string) => `grim-games:${game}-setup:v1`;

export function readLastSetup(rules: RoomsRules): TwoRoomsSetup {
	const stored = readStored<Partial<TwoRoomsSetup>>(setupKey(rules.id));
	const plan = planOf(rules, stored?.rounds ?? 0) ?? rules.rooms.plans[0];
	const rounds = plan.seconds.length;
	const seconds =
		Array.isArray(stored?.seconds) &&
		stored.seconds.length === rounds &&
		stored.seconds.every((s) => Number.isInteger(s))
			? stored.seconds
			: [...plan.seconds];
	const known = new Set(extraCards(rules).map((card) => card.id));
	const extras = Array.isArray(stored?.extras) ? stored.extras.filter((id) => known.has(id)) : [];
	return { rounds, seconds, extras };
}

export function saveLastSetup(game: string, setup: TwoRoomsSetup): void {
	writeStored(setupKey(game), setup);
}
