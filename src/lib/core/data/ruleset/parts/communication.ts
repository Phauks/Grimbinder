/**
 * How people talk in an online game, by day and by night (Trevor, 2026-12-17: "available methods
 * of communication are decided by the game file"; a game setting says "what ppl can say at night,
 * if they can message, if the audio channel is open, if videos are open"; whether room chat stays
 * when people move "is something designed into the game", not a choice for a Storyteller). A game
 * that leaves it out plays as Blood on the Clocktower does online.
 */
import { about, anyOf, B, obj, oneOf, opt, worded } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** The ways of talking a Storyteller may change at night, one switch each (Trevor, 2026-12-23). */
export const NIGHT_WAYS = ['voice', 'video', 'chat', 'private', 'talks'] as const;
export type NightWay = (typeof NIGHT_WAYS)[number];

/** Whom a player may message privately in a game's call. */
export const PRIVATE_WITH = ['none', 'neighbours', 'anyone'] as const;
export type PrivateWith = (typeof PRIVATE_WITH)[number];

/**
 * What people outside a private talk or a place see of those in it (Trevor, 2026-12-31: "controls
 * on what information is shared for those outside private rooms"): their cameras without sound,
 * who they are, or nothing.
 */
export const SEEN_OUTSIDE = ['video', 'shown', 'hidden'] as const;
export type SeenOutside = (typeof SEEN_OUTSIDE)[number];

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
				oneOf(PRIVATE_WITH)
			)
		})
	);

const talks = (when: string) =>
	about(
		`Private talks ${when}, where players talk apart in the call: \`video\`, everyone sees their cameras without sound; \`shown\`, who is talking; \`hidden\`, only the Storyteller does; or \`off\` (the default).`,
		worded(
			{
				names: {
					video: 'Everyone sees them, without sound',
					shown: 'Everyone sees who is talking',
					hidden: 'Hidden',
					off: 'Off'
				}
			},
			oneOf([...SEEN_OUTSIDE, 'off'])
		)
	);

export const COMMUNICATION = gamePart(
	about(
		'How people talk in an online game.',
		obj({
			day: phase('by day'),
			night: phase('at night'),
			talksDay: opt(talks('by day')),
			talksNight: opt(talks('at night')),
			placesSeen: opt(
				about(
					'What others see of people in one of the places besides Town: `video`, their cameras without sound; `shown`, who is there (the default); or `hidden`, only the Storyteller sees.',
					worded(
						{
							names: {
								video: 'Everyone sees them, without sound',
								shown: 'Everyone sees who is there',
								hidden: 'Hidden'
							}
						},
						oneOf(SEEN_OUTSIDE)
					)
				)
			),
			nightChoices: opt(
				about(
					'What the Storyteller may change about talking at night: any of `voice`, `video`, `chat`, `private` and `talks` the game has. Left out, all; an empty list, none.',
					worded(
						{
							names: {
								voice: 'Talking aloud',
								video: 'Cameras',
								chat: 'Typed chat',
								private: 'Private messages',
								talks: 'Private talks'
							}
						},
						anyOf(NIGHT_WAYS)
					)
				)
			),
			chatOnMove: about(
				'When a player moves to another room: `forget` clears their typed chat, `keep` keeps it.',
				oneOf(['forget', 'keep'])
			),
			spectatorChat: about('Spectators chat among themselves, and the Storyteller reads it.', B),
			spectatorVoice: about(
				'Spectators may talk, and type in the chat, with everyone in Town while voice is open there; otherwise they only listen.',
				B
			),
			spectatorVideo: about(
				'Spectators may show their cameras to everyone in Town while cameras are open there; otherwise they only watch.',
				B
			),
			storyteller: about(
				"Players' messages to the Storyteller, at a table (`inPerson`) and online: `one-way`, which only the Storyteller reads; or `two-way`, a chat.",
				obj({
					inPerson: oneOf(['one-way', 'two-way']),
					online: oneOf(['one-way', 'two-way'])
				})
			)
		})
	),
	{
		day: { voice: 'open', video: 'open', chat: 'open', private: 'neighbours' },
		night: { voice: 'call', video: 'call', chat: 'call', private: 'none' },
		// As at a table, where everyone sees who walks off together (Trevor, 2026-12-22).
		talksDay: 'shown',
		talksNight: 'off',
		chatOnMove: 'forget',
		spectatorChat: true,
		// Trevor, 2026-12-22: "Spectators likely won't be allowed to use cameras in clocktower, but we
		// should have functionality so they can for other games"; "Same with voice".
		spectatorVoice: false,
		spectatorVideo: false,
		// Trevor, 2026-12-17: "Chat directionality is a game rule, that may depend if the game is
		// in person or not". At a table, players can't see a message once sent (2026-10-27);
		// online, as in the official app, it is a chat.
		storyteller: { inPerson: 'one-way', online: 'two-way' }
	}
);
