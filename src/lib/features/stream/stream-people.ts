/** Who a stream's page draws, and how: the seats' people joined to the media arriving. */
import { electionRules, type ElectionRules } from '#lib/core/elections/rules.ts';
import { roomImagePath } from '#lib/core/sync/room-images.ts';
import type { ShownStream, StreamedPerson, StreamSeat } from '#lib/core/stream/stream-view.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { partnerMark } from '#lib/features/elections/election-words.ts';
import type { RemoteMedia } from '#lib/features/voice/voice-call.svelte.ts';

/** One face on the page. Someone who hasn't said yes has only their number. */
export interface Shown {
	key: string;
	/** Their name, or "Player 5", or Storyteller. */
	name: string;
	/** Their seat's number, drawn where someone has said no. */
	number?: number;
	speaker?: string;
	picture?: string;
	video?: MediaStream;
	seat?: StreamSeat;
}

function shown(
	person: StreamedPerson | undefined,
	fallback: string,
	code: string,
	media: readonly RemoteMedia[]
): Omit<Shown, 'key'> {
	if (!person) return { name: fallback };
	const video = media.find((m) => m.kind === 'video' && m.speaker === person.speaker)?.stream;
	return {
		name: person.name || fallback,
		speaker: person.speaker,
		...(person.picture && { picture: roomImagePath(code, person.picture) }),
		...(video && { video })
	};
}

/** Everyone with a seat, clockwise. */
export function seatedFaces(
	view: ShownStream,
	code: string,
	media: readonly RemoteMedia[]
): (Shown & { seat: StreamSeat })[] {
	return view.seats.map((seat) => ({
		key: seat.seatId,
		seat,
		...(!seat.person && { number: seat.number }),
		...shown(seat.person, t('stream.page.player', { number: seat.number }), code, media)
	}));
}

/** The Storyteller, in a game that has one: named only once they said yes. */
export function storytellerFace(
	view: ShownStream,
	code: string,
	media: readonly RemoteMedia[]
): Shown | undefined {
	return (
		view.storyteller && {
			key: 'storyteller',
			...shown(view.storyteller.person, t('voice.call.storyteller'), code, media)
		}
	);
}

/** The rules of the election game being streamed, if it is one. */
export function rulesOf(view: ShownStream): ElectionRules | undefined {
	if (!view.election) return undefined;
	const file = view.party?.file;
	return file && 'election' in file ? file : electionRules(view.party?.kind ?? '');
}

/** What an election game's board says of a seat: its leader, or who they want beside them. */
export function officeOf(view: ShownStream, seat: number): string | undefined {
	const rules = rulesOf(view);
	if (!view.election || !rules || view.election.phase === 'over') return undefined;
	const { leader, nominated, phase } = view.election;
	if (seat === leader) return rules.election.words.leader;
	if (!nominated.includes(seat)) return undefined;
	return phase === 'vote' ? `${partnerMark(rules)}?` : partnerMark(rules);
}
