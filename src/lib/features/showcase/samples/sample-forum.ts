/** The forum as the sample account sees it: posts to read, search and answer, on this device alone. */
import {
	inReadingOrder,
	parsePostPath,
	readListRequest,
	readPost,
	readPostText,
	type ForumList,
	type ForumPost,
	type ForumReply,
	type ForumRequest,
	type ForumThread,
	type ForumWords,
	type ForumWriter
} from '#lib/core/forum/forum.ts';
import { DAY, HOUR, MINUTE, SAMPLE_USER, ago } from './sample-people.ts';

const writer = (username: string): ForumWriter => ({ username, icon: null });
const YOU = writer(SAMPLE_USER.username ?? 'You');

const words = (by: ForumWriter, text: string, at: number): ForumWords => ({
	writer: by,
	text,
	at,
	links: false,
	mine: by === YOU
});

const reply = (id: string, name: string, text: string, since: number, under?: string) => ({
	...words(writer(name), text, ago(since)),
	id,
	settled: false,
	...(under && { under })
});

type Kept = Pick<ForumPost, 'n' | 'board' | 'title'> &
	Partial<Pick<ForumPost, 'pinned' | 'closed' | 'request'>> & {
		words: ForumWords;
		replies: ForumReply[];
	};

const posts: Kept[] = [
	{
		n: 1,
		board: 'news',
		title: 'Welcome to the forum',
		pinned: true,
		closed: true,
		words: words(
			writer('Ana'),
			'Ask about a ruling, find help with running a game, or tell people what you made.',
			ago(20 * DAY)
		),
		replies: []
	},
	{
		n: 2,
		board: 'rulings',
		title: 'Can someone take back a vote before the count ends?',
		words: words(
			YOU,
			'Fay put a hand up, then took it down just before I counted it. Does the vote stand?',
			ago(5 * HOUR)
		),
		replies: [
			{
				...reply('sample-1', 'Ben', 'At our table a hand counts when you reach it.', 4 * HOUR),
				settled: true
			},
			reply('sample-2', 'Cat', 'Same here. Say so before the first vote.', 3 * HOUR, 'sample-1')
		]
	},
	{
		n: 3,
		board: 'running',
		title: 'How do you keep the first night short with 12 players?',
		words: words(writer('Dev'), 'Mine took 15 minutes and people got restless.', ago(2 * DAY)),
		replies: [
			reply('sample-3', 'Gus', 'Set the reminders out before anyone sits down.', DAY),
			reply('sample-4', 'Eve', 'Quiet music helps the people who are waiting.', 40 * MINUTE)
		]
	},
	{
		n: 4,
		board: 'workshop',
		title: 'My first script, for 7 to 9 players',
		words: words(writer('Eve'), 'I’d love to hear how it plays with a new group.', ago(4 * DAY)),
		replies: []
	},
	{
		n: 5,
		board: 'requests',
		title: 'The bell rings after I pause the day timer',
		request: { ask: 'fix', status: 'in-progress' },
		words: words(
			YOU,
			'I paused it at 0:40 to settle an argument, and it still rang a minute later.',
			ago(3 * DAY)
		),
		replies: [reply('sample-5', 'Ana', 'I found it, and the fix is on its way.', 6 * HOUR)]
	},
	{
		n: 6,
		board: 'requests',
		title: 'Let me copy last week’s seating',
		request: { ask: 'feature', status: 'done' },
		words: words(writer('Gus'), 'We’re the same eight people every Friday.', ago(9 * DAY)),
		replies: []
	}
];
let accepted = true;

function listed({ n, board, title, pinned, closed, request, words, replies }: Kept): ForumPost {
	return {
		n,
		board,
		title,
		writer: words.writer,
		at: words.at,
		lastAt: Math.max(words.at, ...replies.map((one) => one.at)),
		replies: replies.length,
		pinned: !!pinned,
		closed: !!closed,
		settled: replies.some((one) => one.settled),
		...(request && { request })
	};
}

const opened = (kept: Kept): ForumThread => ({
	post: listed(kept),
	words: kept.words,
	replies: inReadingOrder(kept.replies),
	accepted
});

export function sampleForumList(body: unknown): ForumList {
	const { board, game, search, status, mine } = readListRequest(body);
	const looked = search?.toLowerCase();
	const found = posts
		.filter(
			(one) =>
				!game &&
				(!mine || one.words.mine) &&
				(!board || one.board === board) &&
				(!status || one.request?.status === status) &&
				(!looked || `${one.title} ${one.words.text}`.toLowerCase().includes(looked))
		)
		.map(listed)
		.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastAt - a.lastAt);
	return {
		posts: found,
		page: 1,
		pages: 1,
		count: found.length,
		asOf: Date.now(),
		accepted
	};
}

export function acceptSampleRules(): object {
	accepted = true;
	return {};
}

export function startSamplePost(body: unknown): ForumThread | undefined {
	const asked = readPost(body);
	if (!asked) return undefined;
	const { board, title, text, ask } = asked;
	const request: ForumRequest | undefined = ask && { ask, status: 'new' };
	const n = Math.max(...posts.map((one) => one.n)) + 1;
	const kept: Kept = {
		n,
		board,
		title,
		words: words(YOU, text, Date.now()),
		replies: [],
		...(request && { request })
	};
	posts.push(kept);
	return opened(kept);
}

/** A post opened, replied to or marked as answered; undefined, so refused, for anything else. */
export function samplePost(
	path: string,
	method: string,
	body: Record<string, unknown>
): ForumThread | undefined {
	const asked = parsePostPath(path);
	const kept = asked && posts.find((one) => one.n === asked.n);
	if (!kept) return undefined;
	if (method === 'GET') return asked.action ? undefined : opened(kept);
	if (asked.action === 'reply') {
		const text = readPostText(body);
		if (!text) return undefined;
		const under = typeof body.under === 'string' ? body.under : undefined;
		kept.replies.push({
			...words(YOU, text, Date.now()),
			id: `sample-new-${kept.replies.length + 1}`,
			settled: false,
			...(under && { under })
		});
		return opened(kept);
	}
	if (asked.action === 'settle') {
		kept.replies = kept.replies.map((one) => ({ ...one, settled: one.id === body.reply }));
		return opened(kept);
	}
	return undefined;
}
