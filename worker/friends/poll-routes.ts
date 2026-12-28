/** `/api/friends/groups/polls`: a group's polls (core/polls), for its members. */
import { parsePollDraft } from '../../src/lib/core/polls/polls.ts';
import {
	GROUP_POLL_DELETE_API,
	GROUP_POLL_END_API,
	GROUP_POLL_PICK_API,
	GROUP_POLL_POST_API,
	GROUP_POLLS_API,
	normaliseGroupCode,
	type GroupPoll,
	type GroupPollsResponse
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { isSuspended } from '../account/objects.ts';
import { friendGroup } from './groups.ts';
import { describe, fail, friendBook, json, type FriendsEnv } from './routes.ts';
import { refuseWords } from '../stopped-words.ts';

/**
 * The polls as `me` sees them, each with who posted it; undefined when they aren't in the group.
 * One from someone they block is left out.
 */
async function pollsFor(
	env: FriendsEnv,
	me: string,
	code: string
): Promise<GroupPoll[] | undefined> {
	const group = friendGroup(env, code);
	const [polls, info, links] = await Promise.all([
		group.polls(me),
		group.info(),
		friendBook(env, me).contents(Date.now())
	]);
	if (!polls) return undefined;
	const blocked = new Set(links.blocked.map(({ id }) => id));
	const posters = [...new Set(polls.map(({ by }) => by))].filter((id) => !blocked.has(id));
	const people = await describe(
		env,
		posters.map((id) => ({ id, at: 0 }))
	);
	return (
		polls
			// Without a poster it is by a closed account, as a deleted one's polls go with it.
			.filter(({ by }) => !blocked.has(by) && people.some(({ id }) => id === by))
			.map(({ by: poster, ...poll }) => {
				const by = people.find(({ id }) => id === poster);
				return {
					...poll,
					...(by ? { by } : {}),
					...(poster === me || info?.owner === me ? { mayEnd: true as const } : {})
				};
			})
	);
}

/** Handles a polls path for `me`; undefined for any other. */
export async function handlePolls(
	env: FriendsEnv,
	path: string,
	me: string,
	body: Record<string, unknown> | undefined
): Promise<Response | undefined> {
	if (path !== GROUP_POLLS_API && !path.startsWith(`${GROUP_POLLS_API}/`)) return undefined;
	const code = normaliseGroupCode(body?.code);
	if (!code) return fail(404, 'Not found');
	const group = friendGroup(env, code);
	const poll = Number.isSafeInteger(body?.poll) ? (body!.poll as number) : 0;
	let done = path === GROUP_POLLS_API;
	if (path === GROUP_POLL_POST_API) {
		const draft = parsePollDraft(body?.draft, Date.now());
		if (!draft) return fail(400, 'Check the question and its answers.');
		if (await isSuspended(env, me)) {
			return fail(403, 'Your account is suspended, so you can’t post polls.');
		}
		const refused = refuseWords(draft);
		if (refused) return refused;
		const posted = await group.postPoll(me, draft);
		if (posted === 'full') {
			return fail(409, 'This group can’t have any more open polls. Close one first.');
		}
		done = posted;
	} else if (path === GROUP_POLL_PICK_API) {
		const { answer, on } = body ?? {};
		done =
			Number.isSafeInteger(answer) &&
			typeof on === 'boolean' &&
			(await group.pickAnswer(me, poll, answer as number, on));
	} else if (path === GROUP_POLL_END_API) done = await group.changePoll(me, poll, 'end');
	else if (path === GROUP_POLL_DELETE_API) done = await group.changePoll(me, poll, 'delete');
	const polls = done ? await pollsFor(env, me, code) : undefined;
	return polls ? json({ polls } satisfies GroupPollsResponse) : fail(404, 'Not found');
}

/** For "Download my data": the polls `me` posted, and what they picked, in each of their groups. */
export async function exportPolls(env: FriendsEnv, me: string): Promise<object[]> {
	const codes = await friendBook(env, me).groups();
	const found = await Promise.all(codes.map((code) => friendGroup(env, code).polls(me)));
	return found
		.flatMap((polls) => polls ?? [])
		.map(({ by, question, kind, answers, endsAt }) => {
			const mine = by === me;
			const picked = answers.filter((answer) => answer.mine).map(({ value }) => value);
			return {
				question,
				kind,
				endsAt,
				picked,
				...(mine ? { posted: true, answers: answers.map(({ value }) => value) } : {})
			};
		})
		.filter(({ picked, posted }) => posted || picked.length);
}
