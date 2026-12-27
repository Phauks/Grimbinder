import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { publicBlock, publicHistory, publicOutcome, type PublicStage } from './public-history.ts';

const CAST = [
	'cardcounter',
	'pianoplayer',
	'deputy',
	'folkhero',
	'gunfighter',
	'apothecary',
	'outlaw'
];
const of = (s: Scenario, nights?: Record<number, number>) =>
	publicHistory({ log: s.session.log, characters: s.characters, ...(nights ? { nights } : {}) });
const vote = (s: Scenario, by: SeatRef, nominee: SeatRef, voters: SeatRef[]) =>
	s.nominate(by, nominee).do((g) => ({
		type: 'RecordVotes',
		entryId: g.game.today.entries.at(-1)!.entryId,
		voters: voters.map((v) => g.seat(v))
	}));
/** Each stage in short, its seats by character. */
function told(s: Scenario) {
	const { seats, stages } = of(s);
	const who = (list: number[]) =>
		list.map((i) => s.game.seats[seats[i]].characterId as CharacterId);
	return stages.map((stage: PublicStage) => ({
		stage: `${stage.kind} ${stage.number}`,
		died: who(stage.died),
		...(stage.revived.length ? { revived: who(stage.revived) } : {}),
		...(stage.kind === 'day' && stage.executed.length ? { executed: who(stage.executed) } : {})
	}));
}

describe('the game so far as the town saw it', () => {
	it('tells nothing before the first dawn', () => {
		expect(of(scenario(CAST)).stages).toEqual([]);
		// Marked dead during the first night: told at dawn.
		expect(of(scenario(CAST).dies('deputy', 'outlaw')).stages).toEqual([]);
	});

	it('tells each night and day in order, with who was dead at dawn and who was executed', () => {
		const s = scenario(CAST).newDay().execute('folkhero').dies('deputy', 'outlaw').newDay();
		expect(told(s)).toEqual([
			{ stage: 'night 1', died: [] },
			{ stage: 'day 1', died: [], executed: ['folkhero'] },
			{ stage: 'night 2', died: ['deputy'] },
			{ stage: 'day 2', died: [] }
		]);
	});

	it("keeps tonight's deaths until dawn", () => {
		const s = scenario(CAST).newDay().execute('folkhero').dies('deputy', 'outlaw');
		expect(told(s)).toEqual([
			{ stage: 'night 1', died: [] },
			{ stage: 'day 1', died: [], executed: ['folkhero'] }
		]);
	});

	it('tells a death by day apart from the night, by when the night began here', () => {
		const s = scenario(CAST).newDay().dies('outlaw', 'gunfighter');
		expect(told(s).at(-1)).toEqual({ stage: 'day 1', died: ['outlaw'] });
		const later = s.newDay();
		// Nothing says when that day ended: a death then is told at dawn, as announced.
		expect(told(later).map((x) => x.died)).toEqual([[], [], ['outlaw'], []]);
		const at = later.session.log.entries.at(-1)!.at;
		expect(of(later, { 2: at + 1 }).stages.map((x) => x.died.length)).toEqual([0, 0, 1, 0]);
		const dawn = {
			...later.session.log,
			entries: later.session.log.entries.map((e, i) => ({ ...e, at: i }))
		};
		const nights = { 2: dawn.entries.length - 1 };
		const { stages } = publicHistory({ log: dawn, characters: later.characters, nights });
		expect(stages.map((x) => x.died.length)).toEqual([0, 1, 0, 0]);
	});

	it('forgets what the Storyteller undid', () => {
		const s = scenario(CAST).newDay().execute('folkhero');
		const { entries, cursor } = s.session.log;
		const undone = { entries, cursor: cursor - 1 };
		const day = publicHistory({ log: undone, characters: s.characters }).stages.at(-1);
		expect(day).toMatchObject({ executed: [] });
	});

	it('says who is on the block today, and what the latest vote came to', () => {
		const four: SeatRef[] = ['cardcounter', 'pianoplayer', 'deputy', 'folkhero'];
		const s = vote(scenario(CAST).newDay(), 'cardcounter', 'outlaw', four);
		expect(publicBlock(of(s))).toEqual({ seatId: s.seat('outlaw'), votes: 4 });
		expect(publicOutcome(of(s), 0)).toEqual({ result: 'on-the-block' });
		const later = vote(s, 'pianoplayer', 'deputy', ['cardcounter']);
		expect(publicBlock(of(later))).toEqual({ seatId: s.seat('outlaw'), votes: 4 });
		expect(publicOutcome(of(later), 1)).toEqual({ result: 'short', before: s.seat('outlaw') });
		expect(publicBlock(of(later.newDay()))).toBeUndefined();
	});

	it('shows the hands, the votes the table needed and what came of it', () => {
		const s = vote(scenario(CAST).newDay(), 'cardcounter', 'folkhero', [
			'cardcounter',
			'pianoplayer'
		]);
		const { seats, stages } = of(s);
		const at = (c: SeatRef) => seats.indexOf(s.seat(c));
		expect(stages.at(-1)).toMatchObject({
			nominations: [
				{
					by: at('cardcounter'),
					of: at('folkhero'),
					votes: { hands: [at('cardcounter'), at('pianoplayer')], count: 2, needed: 4 },
					result: 'short'
				}
			]
		});
		// Not counted yet: only who nominated whom.
		const open = of(scenario(CAST).newDay().nominate('cardcounter', 'folkhero')).stages.at(-1);
		expect(open).toMatchObject({ nominations: [{ by: 0, of: 3 }] });
	});

	// Election Official: the three votes are counted "out loud".
	it('counts a hand for what the table heard it was worth', () => {
		const s = scenario(['electionofficial', ...CAST])
			.newDay()
			.reminder('pianoplayer', 'electionofficial', '3 Votes');
		const day = of(vote(s, 'cardcounter', 'folkhero', ['cardcounter', 'pianoplayer'])).stages.at(
			-1
		);
		expect(day).toMatchObject({ nominations: [{ votes: { hands: [1, 2], count: 4 } }] });
	});

	// Presiding Officer: nominations are the Storyteller’s alone.
	it('names nobody for the Storyteller’s own nomination', () => {
		const s = scenario(['presidingofficer', ...CAST]).newDay();
		const day = of(s.do((g) => ({ type: 'Nominate', nominee: g.seat('folkhero') }))).stages.at(-1);
		expect(day).toMatchObject({ nominations: [{ of: 4 }] });
		expect(JSON.stringify(day)).not.toContain('"by"');
	});
});

describe('what the town is never told', () => {
	it('no cause of death, character, reminder or ability', () => {
		const s = scenario(CAST)
			.newDay()
			.execute('folkhero')
			.reminder('pianoplayer', 'apothecary', 'Poisoned')
			.dies('deputy', 'outlaw')
			.newDay()
			.do((g) => ({ type: 'UseAbility', seatId: g.seat('gunfighter'), characterId: 'gunfighter' }));
		const sent = JSON.stringify(of(s));
		for (const secret of [...CAST, 'Poisoned', 'demon', 'cause', 'ability', 'reminder'])
			expect(sent).not.toContain(secret);
	});

	// Ballot Burner: votes with eyes closed, tally secret.
	it('the votes cast with eyes closed, even once the Ballot Burner is dead', () => {
		const cast = ['ballotburner', 'cardcounter', 'pianoplayer', 'deputy', 'outlaw'];
		const s = vote(scenario(cast).newDay(), 'cardcounter', 'deputy', [
			'cardcounter',
			'pianoplayer',
			'outlaw'
		]);
		const day = of(s.dies('ballotburner', 'outlaw').newDay()).stages[1];
		expect(day).toMatchObject({ nominations: [{ by: 1, of: 3, secret: true }] });
		expect(JSON.stringify(day)).not.toMatch(/hands|needed|result/);
	});

	// Revenant: looks dead, still alive, so it counts among
	// the living for the Storyteller's votes needed only.
	it('that someone who looks dead is alive', () => {
		const cast = [
			'revenant',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'folkhero',
			'gunfighter',
			'apothecary'
		];
		const revenant = scenario(cast).newDay().execute('revenant').newDay();
		const cardcounter = scenario(cast).newDay().execute('cardcounter').newDay();
		const needed = (s: Scenario) => {
			const day = of(vote(s, 'deputy', 'folkhero', ['deputy'])).stages.at(-1)!;
			return day.kind === 'day' && day.nominations[0].votes?.needed;
		};
		expect(needed(revenant)).toBe(needed(cardcounter));
		expect(told(revenant).map((x) => x.died)).toEqual([[], [], [], []]);
	});
});
