import { describe, expect, it } from 'vitest';
import {
	answerPick,
	ASK_MS,
	CLAIM_MS,
	dropComputer,
	expire,
	MAX_COMPUTERS,
	newStoryteller,
	NO_COMPUTERS,
	offerComputer,
	pickComputer,
	serversFor,
	takeOver,
	type CallComputers
} from './call-computers.ts';

const HOST = 'host-hash';
const offer = (all: CallComputers, owner: string, hash = `${owner}-key`) =>
	offerComputer(all, {
		id: `${owner}-pc`,
		owner,
		hash,
		...(owner === HOST && { host: true as const })
	});
/** Ana and Ben offered theirs. */
const two = offer(offer(NO_COMPUTERS, 'ana'), 'ben');

describe('picking where the call runs', () => {
	it('moves to someone’s computer only once they agree', () => {
		const asked = pickComputer(two, 'ana-pc', HOST, 0);
		expect(asked.picked).toBeUndefined();
		expect(asked.asked?.id).toBe('ana-pc');
		// Someone else's yes is nothing.
		expect(answerPick(asked, 'ben', true, 1)).toBe(asked);
		const moved = answerPick(asked, 'ana', true, 1);
		expect(moved.picked).toBe('ana-pc');
		expect(moved.asked).toBeUndefined();
	});

	it('leaves the call where it is after a no, or no answer in time', () => {
		const onAna = answerPick(pickComputer(two, 'ana-pc', HOST, 0), 'ana', true, 1);
		const asked = pickComputer(onAna, 'ben-pc', HOST, 10);
		expect(asked.picked).toBe('ana-pc');
		expect(answerPick(asked, 'ben', false, 11)).toEqual(onAna);
		expect(answerPick(asked, 'ben', true, 10 + ASK_MS)).toEqual(onAna);
		expect(expire(asked, 9 + ASK_MS)).toBe(asked);
		expect(expire(asked, 10 + ASK_MS)).toEqual(onAna);
	});

	it('asks again each time, even of someone who agreed before', () => {
		const onAna = answerPick(pickComputer(two, 'ana-pc', HOST, 0), 'ana', true, 1);
		const back = pickComputer(onAna, undefined, HOST, 2);
		expect(back.picked).toBeUndefined();
		expect(pickComputer(back, 'ana-pc', HOST, 3).picked).toBeUndefined();
	});

	it('takes picking your own as your yes', () => {
		const all = offer(two, HOST);
		expect(pickComputer(all, `${HOST}-pc`, HOST, 0)).toMatchObject({ picked: `${HOST}-pc` });
	});

	it('knows nothing of a computer nobody offered', () => {
		expect(pickComputer(two, 'gone', HOST, 0)).toBe(two);
	});
});

describe('offering a computer', () => {
	it('keeps one for each person, with the newest key', () => {
		const again = offer(two, 'ana', 'new-key');
		expect(again.list.map(({ owner }) => owner)).toEqual(['ben', 'ana']);
		expect(again.list[1].hash).toBe('new-key');
	});

	it('goes back to a player’s computer only after another yes', () => {
		const onAna = answerPick(pickComputer(two, 'ana-pc', HOST, 0), 'ana', true, 1);
		expect(offer(onAna, 'ana', 'new-key').picked).toBeUndefined();
		const own = pickComputer(offer(two, HOST), `${HOST}-pc`, HOST, 0);
		expect(offer(own, HOST, 'new-key').picked).toBe(`${HOST}-pc`);
	});

	it('takes the call off a computer taken back', () => {
		const onAna = answerPick(pickComputer(two, 'ana-pc', HOST, 0), 'ana', true, 1);
		expect(dropComputer(onAna, 'ana-pc')).toEqual({ list: [two.list[1]] });
		expect(dropComputer(onAna, 'ben-pc').picked).toBe('ana-pc');
	});

	it('forgets the oldest past the most a room keeps, never the one in use', () => {
		let all = answerPick(pickComputer(two, 'ana-pc', HOST, 0), 'ana', true, 1);
		for (let i = 0; i < MAX_COMPUTERS - 1; i++) all = offer(all, `p${i}`);
		expect(all.list).toHaveLength(MAX_COMPUTERS);
		expect(all.list.some(({ id }) => id === 'ana-pc')).toBe(true);
		expect(all.list.some(({ id }) => id === 'ben-pc')).toBe(false);
	});

	it('stays its owner’s when they no longer run the room', () => {
		const own = pickComputer(offer(two, HOST), `${HOST}-pc`, HOST, 0);
		const after = takeOver(own, `${HOST}-key`, 'cy');
		expect(after.list.at(-1)).toEqual({ id: `${HOST}-pc`, owner: 'cy', hash: `${HOST}-key` });
		expect(takeOver(own, 'some-other-key', 'cy')).toBe(own);
	});

	it('loses the call when its owner stops running the room, and goes unless they come back', () => {
		const own = pickComputer(offer(two, HOST), `${HOST}-pc`, HOST, 0);
		expect(newStoryteller(own, HOST, 1)).toBe(own);
		const after = newStoryteller(own, 'next', 1);
		expect(after.picked).toBeUndefined();
		expect(after.list).toHaveLength(3);
		expect(newStoryteller(after, 'next', 2)).toBe(after);
		const claimed = takeOver(after, `${HOST}-key`, 'cy');
		expect(expire(claimed, 1 + CLAIM_MS).list).toHaveLength(3);
		expect(expire(after, 1 + CLAIM_MS).list.map(({ owner }) => owner)).toEqual(['ana', 'ben']);
	});

	it('keeps the call on a player’s computer that is somebody else’s when the Storyteller changes', () => {
		const asked = pickComputer(offer(two, HOST), 'ana-pc', HOST, 0);
		const on = answerPick(asked, 'ana', true, 1);
		expect(newStoryteller(on, 'next', 2).picked).toBe('ana-pc');
	});
});

describe('what each device hears', () => {
	const speakerOf = (owner: string) => (owner === 'ben' ? undefined : owner);

	it('tells its upload only to its owner', () => {
		const connected = new Map([
			['ana-pc', 22],
			['ben-pc', undefined]
		]);
		const theirs = serversFor(two, connected, 'ana-pc', { owner: 'cy', speakerOf });
		expect(theirs).toEqual({
			at: 'ana-pc',
			computers: [
				{ id: 'ana-pc', by: 'ana', fits: { hd: expect.any(Number), plain: expect.any(Number) } },
				{ id: 'ben-pc' }
			]
		});
		expect(serversFor(two, connected, 'ana-pc', { owner: 'ana', speakerOf }).mine).toEqual({
			id: 'ana-pc',
			up: 22
		});
	});

	it('leaves out one that isn’t connected, unless the call goes back to it', () => {
		const onAna = answerPick(pickComputer(two, 'ana-pc', HOST, 0), 'ana', true, 1);
		expect(serversFor(onAna, new Map(), undefined, { speakerOf }).computers).toEqual([
			{ id: 'ana-pc', by: 'ana', away: true }
		]);
	});
});
