import { runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	DRAFT_CLOSED,
	type DraftFile,
	type DraftFromServer,
	draftPath,
	type DraftPerson,
	type DraftToServer
} from '../../src/lib/core/drafts/draft-protocol.ts';
import lastOrders from '../../src/lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { DraftCopy } from '../../src/lib/core/drafts/order.ts';
import { itemPath } from '../../src/lib/core/workshop/workshop.ts';
import {
	WORKSHOP_ANSWER_API,
	WORKSHOP_TEAM_API
} from '../../src/lib/core/workshop/workshop-people.ts';
import { erasedAt } from '../../src/lib/core/protocol/account/closing.ts';
import { ADMIN_ACT_API, type ActRequest } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { reportDraftPath } from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { FIRST_VERSION } from '../../src/lib/core/workshop/workshop-version.ts';
import { ADMIN_EMAIL, type Device, signedIn, SITE, testEnv } from '../testing/client.ts';
import { published } from '../testing/publish.ts';
import { deleteAccount } from '../account/delete.ts';
import { endOldData } from '../time-limits.ts';
import { ItemDraft } from './item-draft.ts';
import { handleDrafts } from './routes.ts';

/** A small game of Last Orders' first few characters. */
const GAME = { ...lastOrders, characters: lastOrders.characters.slice(0, 3), scripts: [] };
const game = (author: Device, extra: Record<string, unknown> = {}) =>
	published(author, { kind: 'game', name: 'Mine', game: undefined, file: GAME, ...extra });

/** Every connection of this test. */
let everyone: Open[] = [];
/**
 * Until the draft has heard all that was sent, and every device what that led to: each asks
 * something only it is answered, in turn after what it sent before. Twice, as what one sent
 * reaches the others before its own answer does.
 */
async function settled() {
	for (let round = 0; round < 2; round++) await Promise.all(everyone.map((one) => one.answered()));
	// A connection that closed has been let go of too.
	await new Promise((done) => setTimeout(done, 20));
}

async function ask(device: Device, item: string, own: string, origin = SITE) {
	const url = new URL(SITE + draftPath(item, own));
	const headers: Record<string, string> = {
		Upgrade: 'websocket',
		Origin: origin,
		'CF-Connecting-IP': device.address,
		...(device.cookie && { Cookie: device.cookie })
	};
	return (await handleDrafts(new Request(url, { headers }), testEnv, url))!;
}

/** One person's app with the draft open. */
class Open {
	copy!: DraftCopy;
	you = '';
	people: DraftPerson[] = [];
	readonly heard: DraftFromServer[] = [];
	closed?: number;
	#asked = 1_000_000;
	#answered = () => {};

	constructor(readonly socket: WebSocket) {
		everyone.push(this);
		socket.accept();
		socket.addEventListener('close', ({ code }) => {
			this.closed = code;
			this.#answered();
		});
		socket.addEventListener('message', ({ data }) => {
			const message = JSON.parse(data as string) as DraftFromServer;
			if (message.type === 'refused' && message.n === this.#asked) return this.#answered();
			this.heard.push(message);
			if (message.type === 'draft') {
				this.copy = new DraftCopy(message.draft, message.seq);
				this.you = message.you;
			} else if (message.type === 'people') this.people = message.people;
			else if (message.type === 'refused') this.copy.drop(message.n);
			else if (message.type === 'edit') this.copy.hear(message, message.by === this.you);
		});
	}
	/** Until the draft answers a change that is none, or the connection is closed. */
	answered(): Promise<void> {
		if (this.closed !== undefined) return Promise.resolve();
		const answer = new Promise<void>((done) => (this.#answered = done));
		// One that is closing says so soon.
		if (this.socket.readyState === WebSocket.OPEN) this.send({ type: 'edit', n: ++this.#asked });
		return answer;
	}
	send = (message: DraftToServer | object) => this.socket.send(JSON.stringify(message));
	edit(change: (file: DraftFile['file']) => DraftFile['file']): void {
		const draft = this.copy.file as DraftFile;
		const made = this.copy.edit({ ...draft, file: change(draft.file) });
		if (made) this.send({ type: 'edit', ...made });
	}
	get file() {
		return (this.copy.file as DraftFile).file;
	}
	refusals = () => this.heard.filter((message) => message.type === 'refused');
}

async function open(device: Device, item: string, own = crypto.randomUUID()): Promise<Open> {
	const answer = await ask(device, item, own);
	expect(answer.status).toBe(101);
	const opened = new Open(answer.webSocket!);
	await settled();
	return opened;
}

let accounts = 0;
/** An author, and someone who accepted to work on their item. */
async function pair() {
	const n = ++accounts;
	const author = await signedIn(`author${n}@example.com`, `author${n}`);
	const helper = await signedIn(`helper${n}@example.com`, `helper${n}`);
	const { id } = await game(author);
	await author.post(itemPath(id, 'people'), { action: 'invite', name: `helper${n}` });
	await helper.post(WORKSHOP_ANSWER_API, { item: id, accept: true });
	return {
		author: Object.assign(author, { name: `author${n}` }),
		helper,
		id,
		names: [`author${n}`, `helper${n}`] as const
	};
}
const draftObject = (id: string) => testEnv.ITEM_DRAFTS.get(testEnv.ITEM_DRAFTS.idFromName(id));

afterEach(() => {
	vi.restoreAllMocks();
	everyone = [];
});

describe('who gets in', () => {
	it('nobody signed out, from another site, or who doesn’t work on the item', async () => {
		const { author, id } = await pair();
		const stranger = await signedIn('stranger@example.com', 'stranger');
		await author.post(itemPath(id, 'people'), {
			action: 'invite',
			name: 'stranger',
			role: 'tester'
		});
		const own = crypto.randomUUID();
		const out = Object.assign(await signedIn('out@example.com'), { cookie: undefined });
		expect((await ask(out, id, own)).status).toBe(401);
		expect((await ask(author, id, own, 'https://elsewhere.example')).status).toBe(404);
		expect((await open(stranger, id)).closed).toBe(DRAFT_CLOSED.out);
	});

	it('no draft is made for an item one person works on alone', async () => {
		const alone = await signedIn('alone@example.com', 'alone');
		const { id } = await game(alone);
		expect((await open(alone, id)).closed).toBe(DRAFT_CLOSED.gone);
		expect(await draftObject(id).contents()).toBeUndefined();
	});

	it('someone taken off the item is out at once, and one who leaves it too', async () => {
		const { author, helper, id, names } = await pair();
		const mine = await open(author, id);
		const theirs = await open(helper, id);
		await author.post(itemPath(id, 'people'), { action: 'remove', name: names[1] });
		await settled();
		expect(theirs.closed).toBe(DRAFT_CLOSED.out);
		expect(mine.closed).toBeUndefined();
		expect(mine.people).toHaveLength(1);
		expect((await open(helper, id)).closed).toBe(DRAFT_CLOSED.out);

		await author.post(itemPath(id, 'people'), { action: 'invite', name: names[1] });
		await helper.post(WORKSHOP_ANSWER_API, { item: id, accept: true });
		const again = await open(helper, id);
		await helper.post(WORKSHOP_ANSWER_API, { item: id, accept: false });
		await settled();
		expect(again.closed).toBe(DRAFT_CLOSED.out);
	});

	it('the author’s team, until they are taken off it', async () => {
		const { author, id } = await pair();
		const member = await signedIn('member@example.com', 'member');
		await author.post(WORKSHOP_TEAM_API, { action: 'invite', name: 'member' });
		const [{ team }] = (
			(await (await member.get('/api/workshop/mine')).json()) as {
				invitations: { team: string }[];
			}
		).invitations;
		await member.post(WORKSHOP_ANSWER_API, { team, accept: true });
		const theirs = await open(member, id);
		expect(theirs.file).toMatchObject({ name: GAME.name });
		await author.post(WORKSHOP_TEAM_API, { action: 'remove', name: 'member' });
		await settled();
		expect(theirs.closed).toBe(DRAFT_CLOSED.out);
	});
});

describe('editing', () => {
	it('shows each change to everyone, and who has it open', async () => {
		const { author, helper, id, names } = await pair();
		const mine = await open(author, id);
		const theirs = await open(helper, id);
		expect(mine.people.map(({ name }) => name).sort()).toEqual([...names].sort());
		expect(JSON.stringify(mine.people)).not.toContain(author.id);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		theirs.edit((file) => ({ ...file, about: 'New.' }));
		await settled();
		expect(mine.file).toEqual({ ...GAME, name: 'Ours', about: 'New.' });
		expect(theirs.file).toEqual(mine.file);
	});

	it('lets one person type in a field at a time', async () => {
		const { author, helper, id } = await pair();
		const mine = await open(author, id);
		const theirs = await open(helper, id);
		const at = ['file', 'name'];
		mine.send({ type: 'here', section: 'about', at });
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await settled();
		expect(theirs.people.find((person) => person.id === mine.you)).toMatchObject({
			section: 'about',
			at,
			typing: true
		});
		theirs.edit((file) => ({ ...file, name: 'Theirs', about: 'x' }));
		await settled();
		expect(theirs.refusals()).toMatchObject([{ n: 1, reason: 'taken' }]);
		expect(theirs.file).toEqual(mine.file);
		mine.send({ type: 'here', section: 'about' });
		await settled();
		theirs.edit((file) => ({ ...file, name: 'Theirs' }));
		await settled();
		expect(mine.file.name).toBe('Theirs');
	});

	it('takes nothing that isn’t part of the file, and nothing too large', async () => {
		const { author, id } = await pair();
		const mine = await open(author, id);
		const bad = [
			{ type: 'edit', n: 1, steps: [{ do: 'set', to: ['other'], value: 1 }] },
			{ type: 'edit', n: 2, steps: [{ do: 'set', to: ['file'] }] },
			{ type: 'edit', n: 3, steps: 'x' }
		];
		for (const message of bad) mine.send(message);
		mine.send({
			type: 'edit',
			n: 4,
			steps: [{ do: 'set', to: ['file', 'about'], value: 'x'.repeat(900_000) }]
		});
		await settled();
		expect(mine.refusals().map((message) => message.type === 'refused' && message.reason)).toEqual([
			'bad',
			'bad',
			'bad',
			'full'
		]);
		expect(mine.file).toEqual(GAME);
	});

	it('shows nobody a picture the check held', async () => {
		const { author, helper, id } = await pair();
		const mine = await open(author, id);
		const theirs = await open(helper, id);
		const check = vi.spyOn(testEnv.DATA!, 'checkPicture').mockResolvedValue('held');
		const image = 'data:image/png;base64,iVBORw0KGgo=';
		mine.edit((file) => ({ ...file, image }));
		mine.edit((file) => ({ ...file, about: 'Words' }));
		await settled();
		expect(check).toHaveBeenCalledOnce();
		expect(mine.refusals()).toMatchObject([{ reason: 'picture' }]);
		expect(theirs.file).toEqual({ ...GAME, about: 'Words' });
	});

	it('takes a change sent again only once', async () => {
		const { author, id } = await pair();
		const mine = await open(author, id);
		const change = { type: 'edit', n: 1, steps: [{ do: 'set', to: ['file', 'x'], value: 1 }] };
		mine.send(change);
		mine.send(change);
		await settled();
		expect(mine.heard.filter(({ type }) => type === 'edit')).toHaveLength(1);
	});
});

describe('what is kept', () => {
	it('stays for next time while something in it isn’t published', async () => {
		const { author, helper, id } = await pair();
		const own = crypto.randomUUID();
		const mine = await open(author, id, own);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await settled();
		mine.socket.close();
		await settled();
		const kept = await runInDurableObject(draftObject(id), (_, { storage }) =>
			JSON.stringify([...storage.kv.list()])
		);
		expect(kept).toContain('Ours');
		expect(kept).not.toContain(author.id);
		expect(kept).not.toMatch(/author\d/);
		expect((await open(helper, id)).file.name).toBe('Ours');
		const again = await open(author, id, own);
		expect(again.heard[0]).toMatchObject({
			type: 'draft',
			heard: 1,
			from: FIRST_VERSION,
			newest: FIRST_VERSION
		});
	});

	it('goes once everyone has left and everything in it is published', async () => {
		const { author, id } = await pair();
		const untouched = await open(author, id);
		untouched.socket.close();
		await settled();
		expect(await draftObject(id).contents()).toBeUndefined();

		const mine = await open(author, id);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await settled();
		// Not out yet, whatever a device says.
		mine.send({ type: 'published', version: FIRST_VERSION + 1, seq: 1 });
		await settled();
		expect(await draftObject(id).contents()).toMatchObject({ from: FIRST_VERSION });
		const { version } = await game(author, { id, file: mine.file });
		mine.send({ type: 'published', version, seq: 1 });
		await settled();
		expect(mine.heard.at(-1)).toMatchObject({ type: 'published', version });
		mine.socket.close();
		await settled();
		await runInDurableObject(draftObject(id), (_, { storage }) =>
			expect([...storage.kv.list()]).toEqual([])
		);
	});

	it('is in its author’s copy of their data', async () => {
		const { author, id } = await pair();
		const mine = await open(author, id);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await settled();
		const copy = await (await author.get('/api/account/export')).text();
		expect(copy).toContain('"Ours"');
	});

	it('goes with the item, and closes for everyone', async () => {
		const { author, helper, id } = await pair();
		const mine = await open(author, id);
		const theirs = await open(helper, id);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await author.post(itemPath(id, 'remove'));
		await settled();
		expect([mine.closed, theirs.closed]).toEqual([DRAFT_CLOSED.gone, DRAFT_CLOSED.gone]);
		await runInDurableObject(draftObject(id), (_, { storage }) =>
			expect([...storage.kv.list()]).toEqual([])
		);
	});

	it.each([
		[
			'the item',
			(author: Device & { id: string }, id: string) => author.post(itemPath(id, 'remove'))
		],
		[
			'the author’s account',
			(author: Device & { id: string }) => deleteAccount(testEnv, new URL(SITE), author.id)
		]
	])('goes with %s when the first try broke off', async (_, down) => {
		const { author, helper, id } = await pair();
		const mine = await open(author, id);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await settled();
		vi.spyOn(ItemDraft.prototype, 'end').mockRejectedValueOnce(new Error('Away'));
		await Promise.resolve(down(author, id)).catch(() => {});
		// Still there to try again with.
		expect((await open(helper, id)).file.name).toBe('Ours');
		await down(author, id);
		expect((await open(helper, id)).closed).toBe(DRAFT_CLOSED.out);
		expect(await draftObject(id).contents()).toBeUndefined();
	});

	/** An admin closes the account, for a rule it broke. */
	const close = async (account: string, rule: 'spam' | 'minors') => {
		const admin = await signedIn(ADMIN_EMAIL);
		const act = (request: ActRequest) => admin.post(ADMIN_ACT_API, request);
		const closing = { action: 'delete-account', account, rule, reason: 'No.' } as const;
		return { act, close: () => act(closing) };
	};

	it('waits with its author’s closed account, and is there again when it is kept', async () => {
		const { author, helper, id } = await pair();
		const other = await pair();
		await other.author.post(itemPath(other.id, 'people'), { action: 'invite', name: author.name });
		await author.post(WORKSHOP_ANSWER_API, { item: other.id, accept: true });
		const mine = await open(author, id);
		const theirs = await open(helper, id);
		const onOthers = await open(author, other.id);
		const stays = await open(other.author, other.id);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await settled();
		const { act, close: closeIt } = await close(author.id, 'spam');
		// The first try breaks off at the drafts, and the admin presses Delete again.
		vi.spyOn(ItemDraft.prototype, 'check').mockRejectedValueOnce(new Error('Away'));
		await Promise.resolve(closeIt()).catch(() => {});
		expect((await closeIt()).status).toBe(200);
		await settled();
		const { out } = DRAFT_CLOSED;
		expect([mine, theirs, onOthers, stays].map((one) => one.closed)).toEqual([
			...[out, out, out],
			undefined
		]);
		expect((await open(helper, id)).closed).toBe(out);

		await act({ action: 'keep-account', account: author.id });
		expect((await open(helper, id)).file.name).toBe('Ours');
	});

	it('is erased with its author’s closed account', async () => {
		const { author, helper, id } = await pair();
		const mine = await open(author, id);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await settled();
		await (await close(author.id, 'spam')).close();
		expect(await draftObject(id).contents()).toBeDefined();
		await endOldData(testEnv, erasedAt(Date.now()));
		expect(await draftObject(id).contents()).toBeUndefined();
		expect((await open(helper, id)).closed).toBe(DRAFT_CLOSED.out);
	});

	it('is gone at once with an item removed for the worst rules', async () => {
		const { author, helper, id } = await pair();
		const mine = await open(author, id);
		mine.edit((file) => ({ ...file, name: 'Ours' }));
		await settled();
		await helper.post('/api/reports', {
			...{ kind: 'removal', title: 'A draft', body: 'Look at it.' },
			about: { kind: 'item', id, draft: true }
		});
		const { act, close: closeIt } = await close(author.id, 'minors');
		await closeIt();
		await settled();
		expect(mine.closed).toBe(DRAFT_CLOSED.gone);
		await act({ action: 'keep-account', account: author.id });
		expect(await draftObject(id).contents()).toBeUndefined();
	});

	it('is copied into a report by someone who works on it, for the admins alone', async () => {
		const { author, helper, id } = await pair();
		const mine = await open(author, id);
		mine.edit((file) => ({ ...file, name: 'Rude' }));
		await settled();
		const report = async (device: Device) => {
			const answer = await device.post('/api/reports', {
				kind: 'removal',
				title: 'A draft',
				body: 'Look at it.',
				about: { kind: 'item', id, draft: true }
			});
			return ((await answer.json()) as { id: number }).id;
		};
		const path = reportDraftPath(await report(helper));
		const admin = await signedIn(ADMIN_EMAIL);
		mine.edit((file) => ({ ...file, name: 'Kind' }));
		await settled();
		expect(((await (await admin.get(path)).json()) as DraftFile).file.name).toBe('Rude');
		expect((await helper.get(path)).status).toBe(404);
		// Someone who doesn't work on it says nothing of the draft, and gets nothing in.
		const stranger = await signedIn('reporter@example.com', 'reporter');
		expect((await admin.get(reportDraftPath(await report(stranger)))).status).toBe(404);
	});
});
