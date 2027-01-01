/** Following one player (src/lib/core/sync/room-follow.ts), between real devices in a room. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { SeatId } from '../src/lib/core/model/index.ts';
import type { ChatLine } from '../src/lib/core/sync/chat-lines.ts';
import type { PublicGameState } from '../src/lib/core/sync/public-projection.ts';
import type { PlayerView } from '../src/lib/core/sync/room-protocol.ts';
import { memberId, openRoom, RoomPhone, type FromRoom } from './testing/client.ts';

const [S1, S2, S3] = ['s1', 's2', 's3'] as SeatId[];
const table = () =>
	({
		seats: [S1, S2, S3].map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false })),
		now: { kind: 'day', number: 1 }
	}) as unknown as PublicGameState;
const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
const view = (phone: RoomPhone) => phone.last('player-view') as unknown as PlayerView | undefined;
/** The lines `phone` was sent as the ones of the player it follows. */
const followed = (phone: RoomPhone) =>
	(phone.messages as (FromRoom & { lines: ChatLine[] })[])
		.filter((m) => m.type === 'voice-chat-followed')
		.flatMap((m) => m.lines.map((line) => line.text));

let code: string;
let host: RoomPhone;
let ana: RoomPhone;
let ben: RoomPhone;
let dana: RoomPhone;

/** `phone` types `text` and has it back, so whoever else gets it was sent it too. */
async function types(phone: RoomPhone, text: string, more: object = {}): Promise<ChatLine> {
	say(phone, { type: 'voice-chat', text, ...more });
	const mine = () =>
		(phone.messages as (FromRoom & { message: ChatLine })[]).find(
			(m) => m.type === 'voice-chat' && m.message.text === text
		)?.message;
	return phone.until(mine, `"${text}"`);
}

beforeEach(async () => {
	({ code, host } = await openRoom());
	say(host, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true, kind: 'chat' });
	host.send({ type: 'publish', gameId: 'one', state: table() });
	[ana, ben, dana] = await Promise.all([1, 2, 3].map(() => RoomPhone.connect(code, 'player')));
	for (const [phone, name, seatId] of [
		[ana, 'Ana', S1],
		[ben, 'Ben', S2],
		[dana, 'Dana', undefined]
	] as const) {
		await phone.until(() => view(phone), 'joining');
		phone.send({ type: 'request', name });
		await phone.until(() => view(phone)?.me.name, 'its name');
		if (seatId) host.send({ type: 'seat', memberId: await memberId(phone.key), seatId });
		await phone.until(() => view(phone)?.me.seatId === seatId, 'its seat');
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view'), 'the call');
	}
	host.send({ type: 'following', allow: true });
	await ana.until(() => view(ana)?.followers === false, 'the switch');
	ana.send({ type: 'followers', on: true });
	await dana.until(() => view(dana)?.mayFollow, 'the choice');
});

async function follows(): Promise<void> {
	dana.send({ type: 'follow', seatId: S1 });
	await dana.until(() => view(dana)?.following, 'following');
}

describe('a follower', () => {
	it('gets the player’s private messages and their changes, only while following', async () => {
		const [anaId, benId] = [await memberId(ana.key), await memberId(ben.key)];
		const early = await types(ben, 'Too early', { to: anaId });
		await follows();
		await ben.until(() => view(ben)?.follows?.some((f) => f.seatId === S1), 'the eye');
		const line = await types(ben, 'I am the Sheriff', { to: anaId });
		await types(ana, 'Me too', { to: benId });
		await dana.until(() => followed(dana).length === 2, 'both lines');
		expect(followed(dana)).toEqual(['I am the Sheriff', 'Me too']);
		say(ben, { type: 'voice-chat-edit', id: line.id, text: 'I was the Sheriff' });
		await dana.until(() => dana.last('voice-chat-edit')?.text === 'I was the Sheriff', 'the edit');
		// Nor is what a line from before they followed says now.
		say(ben, { type: 'voice-chat-edit', id: early.id, text: 'Still too early' });
		await ben.until(() => ben.last('voice-chat-edit')?.text === 'Still too early', 'the edit');
		// It isn't theirs to change.
		say(dana, { type: 'voice-chat-react', id: line.id, emoji: '👍', on: true });
		await dana.until(() => dana.last('voice-error')?.reason === 'voice-chat-change', 'a refusal');

		dana.send({ type: 'follow' });
		await dana.until(() => !view(dana)?.following, 'stopping');
		await types(ben, 'Alone again', { to: anaId });
		await types(dana, 'Hello', { channel: 'spectators' });
		expect(followed(dana)).not.toContain('Alone again');
		expect(JSON.stringify(dana.messages)).not.toContain('Still too early');
	}, 20_000);

	it('gets what is typed in Town and privately, not in the Storyteller’s call or a talk', async () => {
		const anaId = await memberId(ana.key);
		await follows();
		say(host, { type: 'voice-call', members: [anaId] });
		await ana.until(
			() => (ana.last('voice-view') as unknown as { view: { called?: boolean } })?.view.called,
			'the call'
		);
		const line = await types(ana, 'Only for the Storyteller');
		say(ana, { type: 'voice-chat-edit', id: line.id, text: 'Still only for them' });
		await ana.until(() => ana.last('voice-chat-edit'), 'the edit');
		say(host, { type: 'voice-call', members: [] });
		await ana.until(
			() => !(ana.last('voice-view') as unknown as { view: { called?: boolean } }).view.called,
			'the call’s end'
		);
		await types(ana, 'For everyone');
		await dana.until(() => followed(dana).includes('For everyone'), 'Town’s');
		expect(followed(dana)).toEqual(['For everyone']);
		expect(JSON.stringify(dana.messages)).not.toContain('only for');
	}, 20_000);

	it('gets notes and private messages only while the player lets them', async () => {
		const [anaId, benId] = [await memberId(ana.key), await memberId(ben.key)];
		const notes = (title: string) => ({
			notes: [{ id: 'game/n1', title, text: 'Ben is evil' }],
			guesses: { [S2]: ['outlaw'] }
		});
		await follows();
		ana.send({ type: 'follow-notes', notes: notes('Too early') });
		ana.send({ type: 'follower-share', what: 'notes', on: true });
		await dana.until(() => view(dana)?.following?.shares.includes('notes'), 'the choice');
		// The room keeps none, so the follower's device asks the player's.
		dana.send({ type: 'follow-notes-wanted' });
		await ana.until(() => ana.last('follow-notes-wanted'), 'being asked');
		ana.send({ type: 'follow-notes', notes: notes('Mine') });
		await dana.until(() => dana.last('follow-notes'), 'the notes');
		expect(dana.last('follow-notes')?.notes).toEqual(notes('Mine'));
		expect(JSON.stringify([ben.messages, host.messages])).not.toContain('Ben is evil');
		// Nobody passes off notes as the player's.
		ben.send({ type: 'follow-notes', notes: notes('Not Ana’s') });

		const line = await types(ben, 'Shared', { to: anaId });
		await dana.until(() => followed(dana).includes('Shared'), 'the message');
		ana.send({ type: 'follower-share', what: 'messages', on: false });
		ana.send({ type: 'follower-share', what: 'notes', on: false });
		await dana.until(() => view(dana)?.following?.shares.length === 0, 'neither');
		await ben.until(() => view(ben)?.follows?.[0].reads?.[0].until, 'being told');
		ana.send({ type: 'follow-notes', notes: notes('Too late') });
		await types(ana, 'For Ben alone', { to: benId });
		say(ben, { type: 'voice-chat-edit', id: line.id, text: 'Changed for Ana' });
		await ana.until(() => ana.last('voice-chat-edit'), 'the edit');
		await types(ana, 'For everyone');
		await dana.until(() => followed(dana).includes('For everyone'), 'Town’s');
		for (const text of ['Too early', 'Too late', 'For Ben alone', 'Changed for Ana', 'Not Ana’s'])
			expect(JSON.stringify(dana.messages)).not.toContain(text);
	}, 20_000);

	it('is held back by a block between them and the player, or whoever writes', async () => {
		const [anaId, benId, danaId] = await Promise.all(
			[ana, ben, dana].map((phone) => memberId(phone.key))
		);
		// Ben blocked Dana, so Ana's messages go to Dana and Ben's don't.
		say(ben, { type: 'voice-chat-blocks', people: [danaId] });
		await types(ben, 'Before', { to: anaId });
		await follows();
		await types(ben, 'Not for Dana', { to: anaId });
		await types(ana, 'For Dana too', { to: benId });
		await dana.until(() => followed(dana).length, 'the line');
		expect(followed(dana)).toEqual(['For Dana too']);

		dana.send({ type: 'follow' });
		await dana.until(() => !view(dana)?.following, 'stopping');
		say(ana, { type: 'voice-chat-blocks', people: [danaId] });
		await types(ana, 'Blocked now', { to: benId });
		dana.send({ type: 'follow', seatId: S1 });
		await dana.until(() => dana.last('follow-refused'), 'a refusal');
		expect(view(dana)?.following).toBeUndefined();
	}, 20_000);

	it('comes along into a room, unless someone there has a block with them', async () => {
		const danaId = await memberId(dana.key);
		interface Told {
			view: { here: string; rooms: { id: string }[]; along?: Record<string, string[]> };
		}
		const told = (phone: RoomPhone) => (phone.last('voice-view') as unknown as Told).view;
		const goes = (phone: RoomPhone, room: string) => say(phone, { type: 'voice-move', room });
		say(host, { type: 'voice-open-room', name: 'Porch' });
		await ana.until(() => told(ana).rooms.length, 'the room');
		const porch = told(ana).rooms[0].id;
		await follows();
		goes(ana, porch);
		await ana.until(() => told(ana).here === porch, 'going');
		expect(told(ana).along).toBeUndefined();
		await types(ana, 'Before the choice');

		// The choice holds at once, and everyone is told who came.
		ana.send({ type: 'follower-share', what: 'rooms', on: true });
		await ben.until(() => told(ben).along?.[porch]?.includes(danaId), 'the follower there');
		await dana.until(() => told(dana).here === porch, 'coming along');
		goes(ben, porch);
		await ben.until(() => told(ben).here === porch, 'going in');
		await dana.until(() => told(dana).here === porch, 'staying');
		await types(ben, 'For those here');
		await dana.until(() => JSON.stringify(dana.messages).includes('For those here'), 'the line');

		// A block sends them back to Town, and so does someone coming in who blocked them.
		say(ben, { type: 'voice-chat-blocks', people: [danaId] });
		await dana.until(() => told(dana).here === 'town', 'going back');
		await types(ben, 'Not for Dana');
		goes(ben, 'town');
		await dana.until(() => told(dana).here === porch, 'coming back');
		goes(ben, porch);
		await dana.until(() => told(dana).here === 'town', 'going back again');
		await types(ben, 'Nor this');
		await types(dana, 'Done', { channel: 'spectators' });
		for (const text of ['Before the choice', 'Not for Dana', 'Nor this'])
			expect(JSON.stringify(dana.messages)).not.toContain(text);
	}, 20_000);

	it('sees the Grimoire the player is shown, one they already look at too', async () => {
		const grimoire = { saved: { secret: 'the whole grimoire' } };
		const give = (id: string) =>
			say(host, { type: 'night-info', id, seatId: S1, info: { kind: 'grimoire' }, grimoire });
		give('g1');
		await ana.until(() => ana.last('night-grimoire'), 'the Grimoire');
		expect(dana.last('night-grimoire')).toBeUndefined();
		await follows();
		await dana.until(() => dana.last('night-grimoire')?.id === 'g1', 'it too');
		expect(view(dana)?.following?.nightInfo).toMatchObject({ id: 'g1' });
		give('g2');
		await dana.until(() => dana.last('night-grimoire')?.id === 'g2', 'the next one');
		expect(ben.last('night-grimoire')).toBeUndefined();
		// Closing it is the player's.
		say(dana, { type: 'night-close', id: 'g2' });
		await types(dana, 'Hello', { channel: 'spectators' });
		expect(view(ana)?.nightInfo).toMatchObject({ id: 'g2' });
	});
});
