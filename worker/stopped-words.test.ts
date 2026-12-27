import { describe, expect, it } from 'vitest';
import type { WordRefusal } from '../src/lib/core/protocol/account/account-protocol.ts';
import { FORUM_POSTS_API, FORUM_RULES_API, FORUM_RULES_AT } from '../src/lib/core/forum/forum.ts';
import { messageActionApi } from '../src/lib/core/protocol/messages/messages-protocol.ts';
import { RULINGS_API } from '../src/lib/core/protocol/rulings/rulings-protocol.ts';
import { SCHEDULE_API } from '../src/lib/core/schedule/schedule.ts';
import type { FriendsResponse } from '../src/lib/core/protocol/friends/friends-protocol.ts';
import { issuePath } from '../src/lib/core/workshop/workshop-issues.ts';
import { itemPath } from '../src/lib/core/workshop/workshop.ts';
import { openRoom, RoomPhone, signedIn } from './testing/client.ts';
import { publish, published } from './testing/publish.ts';

/** Words nobody else may be shown are refused wherever they would be (Trevor, 2026-12-25). */
const BAD = 'you f4ggot';

async function refused(answer: Response, where: string): Promise<void> {
	expect(answer.status, where).toBe(422);
	expect(((await answer.json()) as WordRefusal).stopped, where).toBe('f4ggot');
}

describe('a stopped word', () => {
	it('is refused in every place an account writes', async () => {
		const ann = await signedIn('words-ann@example.com', 'WordsAnn');
		const bob = await signedIn('words-bob@example.com', 'WordsBob');
		const { id } = await published(bob);
		await ann.put('/api/account/adult', { adult: true });
		await ann.post(FORUM_RULES_API, { at: FORUM_RULES_AT });
		const draft = { question: BAD, kind: 'words', answers: ['Yes', 'No'], days: 1 };
		const made = await ann.post('/api/friends/groups/create', { name: 'Fine' });
		const { code } = (await made.json()) as { code: string };

		await refused(await ann.put('/api/account/username', { username: 'f4ggot' }), 'username');
		await refused(await ann.post(messageActionApi('send'), { chat: 'x', text: BAD }), 'message');
		await refused(await ann.post(messageActionApi('start'), { ids: [], name: BAD }), 'chat name');
		await refused(
			await ann.post(messageActionApi('add-heading'), { chat: 'x', name: BAD }),
			'heading'
		);
		await refused(await ann.post(`${RULINGS_API}/ask`, { question: BAD, to: {} }), 'ruling');
		await refused(await ann.post(`${RULINGS_API}/answer`, { id: 1, why: BAD }), 'ruling answer');
		await refused(await ann.post(SCHEDULE_API, { draft: { name: BAD } }), 'scheduled game');
		await refused(await ann.post(SCHEDULE_API, { draft: { about: BAD } }), 'about a game');
		await refused(await ann.post(SCHEDULE_API, { draft: { place: BAD } }), 'place of a game');
		// A card's name is written; the item's id is random letters.
		const card = { kind: 'workshop', target: '7fag234567', title: BAD };
		await refused(await ann.post(messageActionApi('send'), { chat: 'x', card }), 'card');
		const named = { ...card, title: 'Friday Mix' };
		const sent = await ann.post(messageActionApi('send'), { chat: 'x', card: named });
		expect(sent.status, 'card with an id').not.toBe(422);
		await refused(await ann.post('/api/friends/groups/create', { name: BAD }), 'group');
		await refused(
			await ann.post('/api/friends/groups/set-rules', { code, rules: { text: BAD } }),
			'group rules'
		);
		await refused(await ann.post('/api/friends/groups/polls/post', { code, draft }), 'poll');
		await refused(
			await ann.post(FORUM_POSTS_API, { board: 'rulings', title: BAD, text: 'Who dies?' }),
			'forum post'
		);
		await refused(await ann.post(`${FORUM_POSTS_API}/1/reply`, { text: BAD }), 'forum reply');
		const review = { recommend: false, text: BAD, version: 1 };
		await refused(await ann.post(itemPath(id, 'review'), review), 'review');
		await refused(
			await ann.post(issuePath(id), { title: 'Typo', text: BAD, version: 1 }),
			'Workshop issue'
		);
		await refused(await ann.post(issuePath(id, 1, 'reply'), { text: BAD }), 'issue reply');
	});

	it('is refused in a Workshop item, its file included', async () => {
		const maker = await signedIn('words-maker@example.com', 'WordsMaker');
		await refused(await publish(maker, { name: BAD }), 'name');
		const file = [{ id: '_meta', name: 'Mine', author: BAD }, 'imp', 'chef'];
		await refused(await publish(maker, { file }), 'file');
		const { id } = await published(maker);
		const items = [{ id, kind: 'script', name: 'My script', note: BAD }];
		const collection = { format: 1, kind: 'bundle', id: 'mine', name: 'Mine', items };
		await refused(
			await publish(maker, { kind: 'bundle', game: undefined, needs: [id], file: collection }),
			'note in a collection'
		);
	});

	it('goes to nobody in a room, and only its writer is told', async () => {
		const { code, host } = await openRoom();
		const phone = await RoomPhone.connect(code, 'player');
		await phone.until(() => phone.last('player-view'), 'joining');
		phone.send({ type: 'request', name: BAD });
		const told = await phone.until(() => phone.last('word-stopped'), 'being told');
		expect(told).toEqual({ type: 'word-stopped', word: 'f4ggot' });
		phone.send({ type: 'request', name: 'Ann' });
		await host.until(
			() => JSON.stringify(host.last('host-view')).includes('"Ann"') || undefined,
			'Ann'
		);
		expect(JSON.stringify(host.last('host-view'))).not.toContain('f4ggot');
		expect(host.last('word-stopped')).toBeUndefined();
	});

	it('kept in a profile some other way, is left out of what friends see', async () => {
		const ann = await signedIn('look-ann@example.com', 'LookAnn');
		const bob = await signedIn('look-bob@example.com', 'LookBob');
		await ann.post('/api/friends/requests', { username: 'LookBob' });
		await bob.post('/api/friends/accept', { id: ann.id });
		const item = { flavour: BAD, details: [{ label: 'Home group', text: 'Cafe' }] };
		await ann.put('/api/account/docs/profile/player', {
			baseRev: 0,
			body: { store: 'player', item }
		});
		const { looks } = (await (await bob.get('/api/friends')).json()) as FriendsResponse;
		expect(looks?.[ann.id]).toEqual({ details: item.details });
	});

	it('leaves plain swearing alone', async () => {
		const ann = await signedIn('swears@example.com', 'Swears');
		const answer = await ann.post('/api/friends/groups/create', { name: 'Damn good shit' });
		expect(answer.status).toBe(200);
	});
});
