/** The sample account's group, its members and its poll (it owns none, so it runs neither). */
import type {
	GroupMembersResponse,
	GroupPollsResponse,
	GroupsResponse
} from '#lib/core/protocol/groups/groups-protocol.ts';
import { ago, DAY, friend, HOUR, SAMPLE_USER } from './sample-people.ts';

export const SAMPLE_GROUP = 'HARBR234';

let notify = true;
export const sampleGroups = (): GroupsResponse => ({
	groups: [
		{
			code: SAMPLE_GROUP,
			name: 'Harbor Cafe Thursdays',
			owner: false,
			members: 5,
			games: [],
			...(notify ? { notify: true as const } : {})
		}
	]
});

export function notifySampleGroup(on: boolean): GroupsResponse {
	notify = on;
	return sampleGroups();
}

export const SAMPLE_MEMBERS: GroupMembersResponse = {
	members: [
		friend('Ben', 90 * DAY),
		friend('Ana', 60 * DAY),
		friend('Cat', 20 * DAY),
		{ id: SAMPLE_USER.id, username: SAMPLE_USER.username, icon: null, at: ago(15 * DAY) },
		friend('Dev', 2 * DAY)
	],
	requests: []
};

const picks = [3, 1];
const mine = [true, false];
export const samplePolls = (): GroupPollsResponse => ({
	polls: [
		{
			id: 1,
			question: 'What should we play first?',
			kind: 'words',
			answers: ['Something short', 'Something long'].map((value, i) => ({
				value,
				picks: picks[i],
				mine: mine[i]
			})),
			voted: 4,
			endsAt: ago(-2 * DAY),
			ended: false,
			by: friend('Ben', 5 * HOUR)
		}
	]
});

export function pickSample(answer: number, on: boolean): GroupPollsResponse {
	if (mine[answer] !== undefined && mine[answer] !== on) {
		mine[answer] = on;
		picks[answer] += on ? 1 : -1;
	}
	return samplePolls();
}
