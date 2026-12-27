/** The people in a voice channel as a room, whose call's own code (room-voice.ts) then serves them. */
import type { RoomState } from '../../src/lib/core/sync/room.ts';
import { newStoredRoom } from '../../src/lib/core/sync/room-state.ts';
import { CAMERA } from '../../src/lib/core/sync/room-voice-pulls.ts';
import {
	keptApart,
	standingOf,
	type ChannelFace,
	type ChannelPerson
} from '../../src/lib/core/sync/voice-channel.ts';
import type { SfuState } from '../room-voice-sync.ts';

/** Nobody holds this room's host key, so nobody has a Storyteller's powers in it. */
const NOBODY = 'nobody';

/** Whose cameras are on now, by speaker id. */
export const camerasOn = (
	people: readonly ChannelPerson[],
	{ pubs }: Pick<SfuState, 'pubs'>
): string[] =>
	people.flatMap(({ id, adult }) => {
		const pub = pubs[id];
		const has = pub?.tracks.some((track) => track.name === CAMERA.small);
		return adult && has && !pub.cameraOff ? [id] : [];
	});

export function roomOfPeople(people: readonly ChannelPerson[], cameras: readonly string[]) {
	return {
		...newStoredRoom(NOBODY),
		lobby: { open: true, place: 'online' },
		members: people.map((person) => ({
			memberId: person.id,
			name: person.name,
			channel: standingOf(person, people, cameras)
		}))
	} satisfies RoomState;
}

const faceOf = ({ name, icon }: ChannelPerson): ChannelFace => ({ username: name, icon });

/** Everyone here whom `viewer` may meet, themselves included, by speaker id. */
export const facesFor = (
	people: readonly ChannelPerson[],
	viewer: ChannelPerson
): Record<string, ChannelFace> =>
	Object.fromEntries(
		people.filter((each) => !keptApart(each, viewer)).map((each) => [each.id, faceOf(each)])
	);

/** The same for someone who isn't in it, who has blocked or is blocked by `apart`. */
export const facesSeenBy = (
	people: readonly ChannelPerson[],
	account: string,
	apart: readonly string[]
): ChannelFace[] =>
	people
		.filter((each) => !each.apart.includes(account) && !apart.includes(each.account))
		.map(faceOf);

/** The id `account` talks under while this channel is in use: the same each time it comes back. */
export async function speakerId(salt: string, account: string): Promise<string> {
	const bytes = new TextEncoder().encode(`${salt}:${account}`);
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return [...digest.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
