import { undo } from '#lib/core/engine/log.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'undo',
	about:
		'A part of the game record by its path (as `game.at` reads one) as it would be after one Undo; the game is not changed.',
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
		}, undo(at.session).game);
	}
};
