/**
 * Who can talk in each part of a nomination (Trevor, 2026-12-23: "Mute others in nominations
 * needs more specificity", then his pick, "B: Accusation, defence and vote apart"): the
 * nominator says why, the nominated player answers, and the count goes round. The Storyteller
 * chooses once for the room; a part left out is everyone's. The Storyteller is always heard.
 */
import type { SeatId } from '#lib/core/model/index.ts';
import type { NominationVote } from './room-nomination-vote.ts';

/** What each part may be set to besides everyone. */
export const TALK_CHOICES = {
	accusation: ['pair', 'nominator'],
	defence: ['pair', 'nominee'],
	vote: ['pair', 'host']
} as const;

export type TalkPart = keyof typeof TALK_CHOICES;
export type TalkChoice<P extends TalkPart = TalkPart> = (typeof TALK_CHOICES)[P][number];
export const TALK_PARTS = Object.keys(TALK_CHOICES) as TalkPart[];

/** The Storyteller's choices; a part left out is everyone's. */
export type NominationTalk = { [P in TalkPart]?: TalkChoice<P> };

/** Who is heard now, as every device is told: the players, and the part when it says more. */
export interface TalkingNow {
	part?: TalkPart;
	/** None: only the Storyteller. */
	seats: SeatId[];
}

type TalkVote = Pick<NominationVote, 'nominator' | 'nominee' | 'counted' | 'defending'>;

/** The part an open nomination is in: the vote from the moment its count starts. */
export function talkPart(vote: Pick<TalkVote, 'counted' | 'defending'>): TalkPart {
	if (vote.counted > 0) return 'vote';
	return vote.defending ? 'defence' : 'accusation';
}

/** The accusation and the defence are heard apart, so the Storyteller moves on from one to the other. */
export function partsApart(talk: NominationTalk | undefined): boolean {
	return talk?.accusation !== talk?.defence;
}

/** Who is heard in `vote` now; undefined when everyone is. */
export function talkingNow(
	talk: NominationTalk | undefined,
	vote: TalkVote
): TalkingNow | undefined {
	const part = talkPart(vote);
	const choice = talk?.[part];
	if (!choice) return undefined;
	const { nominator, nominee } = vote;
	const seats = {
		// The Storyteller, who can always talk, may have nominated (the Bishop).
		pair: [...new Set([nominator ?? nominee, nominee])],
		nominator: nominator === undefined ? [] : [nominator],
		nominee: [nominee],
		host: []
	}[choice];
	return part === 'vote' || partsApart(talk) ? { part, seats } : { seats };
}

/** `talk` with one part set; everyone clears it. None once every part is everyone's. */
export function withTalk(
	talk: NominationTalk | undefined,
	part: TalkPart,
	choice: TalkChoice | undefined
): NominationTalk | undefined {
	const { [part]: _was, ...rest } = talk ?? {};
	void _was;
	const next: NominationTalk = choice ? { ...rest, [part]: choice } : rest;
	return Object.keys(next).length ? next : undefined;
}

export function isTalkPart(raw: unknown): raw is TalkPart {
	return TALK_PARTS.some((part) => part === raw);
}

export function isTalkChoice(part: TalkPart, raw: unknown): raw is TalkChoice {
	return (TALK_CHOICES[part] as readonly unknown[]).includes(raw);
}
