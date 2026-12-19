import { typedStatement, type TypedStatementInput } from '#lib/core/rules/savant/savant.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'typedStatement',
	about:
		'A statement the Storyteller typed, from `input` ({ words, about?, marked? }): its truth and the reasons (`why`) that say who it is about.',
	game: true,
	args: { input: { kind: 'any' } },
	run: (at, { input }) => {
		const s = gameOf(at);
		return typedStatement(s.game, s.characters, input as TypedStatementInput);
	}
};
