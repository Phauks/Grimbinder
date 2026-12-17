/**
 * How people talk in an online game, by day and by night (Trevor, 2026-12-17: "available methods
 * of communication are decided by the game file"; a game setting says "what ppl can say at night,
 * if they can message, if the audio channel is open, if videos are open"; whether room chat stays
 * when people move "is something designed into the game", not a choice for a Storyteller). A game
 * that leaves it out plays as Blood on the Clocktower does online.
 */
import { about, B, obj, oneOf } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

const channel = (what: string) =>
	about(
		`${what}: \`open\`, with everyone in the same room; \`call\`, only the people in the Storyteller's call; or \`off\`.`,
		oneOf(['open', 'call', 'off'])
	);

const phase = (when: string) =>
	about(
		`How people talk ${when}.`,
		obj({
			voice: channel('Talking aloud'),
			video: channel('Cameras'),
			chat: channel('Typed chat'),
			private: about(
				'Private messages between players: `none`, `neighbours` (the players seated either side) or `anyone`. The Storyteller can always be messaged privately.',
				oneOf(['none', 'neighbours', 'anyone'])
			)
		})
	);

export const COMMUNICATION = gamePart(
	about(
		'How people talk in an online game.',
		obj({
			day: phase('by day'),
			night: phase('at night'),
			chatOnMove: about(
				'When a player moves to another room: `forget` clears their typed chat, `keep` keeps it.',
				oneOf(['forget', 'keep'])
			),
			spectatorChat: about('Spectators chat among themselves, and the Storyteller reads it.', B)
		})
	),
	{
		day: { voice: 'open', video: 'open', chat: 'open', private: 'neighbours' },
		night: { voice: 'call', video: 'call', chat: 'call', private: 'none' },
		chatOnMove: 'forget',
		spectatorChat: true
	}
);
