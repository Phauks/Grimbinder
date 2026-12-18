import { gameOf, type Probe } from './probe.ts';

/** A part of the game record, by its path. */
export const probe: Probe = {
	id: 'game.at',
	about:
		'A part of the game record by its path, parts joined by dots: "bluffs.0", "storytellerAbilities", "seats.@2.reminders" (a seat as "@" and its place or character).',
	game: true,
	args: { path: { kind: 'text' } },
	run: (input, { path }) => {
		const at = gameOf(input);
		return (path as string).split('.').reduce<unknown>((value, part) => {
			const key = part.startsWith('@')
				? at.seat(/^@\d+$/.test(part) ? Number(part.slice(1)) : part.slice(1))
				: part;
			return typeof value === 'object' && value !== null
				? (value as Record<string, unknown>)[key]
				: undefined;
		}, at.game);
	}
};
