/**
 * Who is where by day (plan M231): Town and the places besides it, from what the room told this
 * device (core/sync/room-voice.ts). A place is one of the call's rooms.
 */
import {
	isCo,
	isStoryteller,
	placesSeen,
	STORYTELLER,
	TOWN,
	type VoiceRoom,
	type VoiceView
} from '#lib/core/sync/room-voice.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';
import { talkOfOther } from '../talks/talk-now.ts';

type Told = Pick<VoiceCall, 'view' | 'names' | 'seats' | 'you' | 'noStoryteller'>;

/**
 * The place `who` went to, or was taken along into by the player they follow; none while they are
 * in Town, or it isn't told.
 */
export function placeOf(
	view: VoiceView | undefined,
	who: string | undefined
): VoiceRoom | undefined {
	return who === undefined
		? undefined
		: view?.rooms.find(
				({ id }) => view.people[id]?.includes(who) || view.along?.[id]?.includes(who)
			);
}

/** The followers taken along into the place `id`, who hear it. */
export const alongAt = (view: VoiceView | undefined, id: string): readonly string[] =>
	view?.along?.[id] ?? [];

/** Who is in the place `id`, or in Town: whoever runs the game first, then the players by name. */
export function peopleAt(call: Told, id: string): string[] {
	const { view } = call;
	const mine = view?.talks?.mine;
	const inTalk = (who: string) =>
		!!talkOfOther(view, who) || (mine?.since !== undefined && mine.people.includes(who));
	const seated = Object.keys(call.seats).filter((who) => call.names[who]);
	const others = Object.keys(call.names).filter(isCo);
	const everyone = call.noStoryteller ? seated : [STORYTELLER, ...others, ...seated];
	const here =
		id === TOWN ? everyone.filter((who) => !placeOf(view, who)) : (view?.people[id] ?? []);
	const name = (who: string) => call.names[who] ?? '';
	return here
		.filter((who) => !inTalk(who))
		.sort(
			(a, b) =>
				Number(isStoryteller(b)) - Number(isStoryteller(a)) || name(a).localeCompare(name(b))
		);
}

/** Whether everyone elsewhere sees the cameras of the people in a place, or in a private talk. */
export function camerasSeenOutside(call: Told & Pick<VoiceCall, 'room'>, of: 'place' | 'talk') {
	const { view, room } = call;
	if (!view || !room.video) return false;
	const { communication: rules, phase } = view;
	if (rules[phase].video !== 'open') return false;
	const talks = phase === 'day' ? rules.talksDay : rules.talksNight;
	return (of === 'place' ? placesSeen(rules) : talks) === 'video';
}

/** Whether a player may go in now: what stops them, or nothing. */
export function closedTo(view: VoiceView, room: VoiceRoom): 'locked' | 'full' | undefined {
	if (room.locked) return 'locked';
	if (view.unseen) return view.unseen.full.includes(room.id) ? 'full' : undefined;
	// The Storyteller takes nobody's place.
	const players = (view.people[room.id] ?? []).filter((who) => !isStoryteller(who));
	return room.cap !== undefined && players.length >= room.cap ? 'full' : undefined;
}

/** The seats of people in another place or private talk than this device. */
export function awaySeats(call: Told): ReadonlySet<string> {
	const { view, seats, you } = call;
	const here = placeOf(view, you)?.id;
	return new Set(
		Object.entries(seats).flatMap(([who, seat]) => {
			const place = placeOf(view, who)?.id;
			return (place && place !== here) || talkOfOther(view, who) ? [seat] : [];
		})
	);
}
