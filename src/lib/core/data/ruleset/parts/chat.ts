/**
 * Online room chat (Trevor, 2026-12-17: whether it stays when people move "is something designed
 * into the game", not a choice for a Storyteller). A game that leaves it out forgets: moving to
 * another room clears a phone's chat.
 */
import { about, obj, oneOf } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

export const CHAT = gamePart(
	about(
		'Online room chat.',
		obj({
			onMove: about(
				'When a player moves to another room: `forget` clears their chat, `keep` keeps it.',
				oneOf(['forget', 'keep'])
			)
		})
	),
	{ onMove: 'forget' }
);
