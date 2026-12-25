/** A group's polls (core/polls), read and changed through `worker/friends/poll-routes.ts`. */
import type { PollDraft } from '#lib/core/polls/polls.ts';
import { call } from '#lib/features/account/account-api.ts';
import {
	GROUP_POLL_DELETE_API,
	GROUP_POLL_END_API,
	GROUP_POLL_PICK_API,
	GROUP_POLL_POST_API,
	GROUP_POLLS_API,
	type GroupPoll,
	type GroupPollsResponse
} from '#lib/core/protocol/groups/groups-protocol.ts';

/** Every call answers with the group's polls as they are after it. */
async function polls(path: string, body: object): Promise<GroupPoll[]> {
	return (await call<GroupPollsResponse>(path, 'POST', body)).polls;
}

export const pollsApi = {
	list: (code: string) => polls(GROUP_POLLS_API, { code }),
	post: (code: string, draft: PollDraft) => polls(GROUP_POLL_POST_API, { code, draft }),
	pick: (code: string, poll: number, answer: number, on: boolean) =>
		polls(GROUP_POLL_PICK_API, { code, poll, answer, on }),
	end: (code: string, poll: number) => polls(GROUP_POLL_END_API, { code, poll }),
	delete: (code: string, poll: number) => polls(GROUP_POLL_DELETE_API, { code, poll })
};
