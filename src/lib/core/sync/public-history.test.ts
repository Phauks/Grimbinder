import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { publicBlock, publicHistory, publicOutcome, type PublicStage } from './public-history.ts';

const CAST = ['chef', 'empath', 'monk', 'saint', 'slayer', 'poisoner', 'imp'];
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
		expect(of(scenario(CAST).dies('monk', 'imp')).stages).toEqual([]);
	});

	it('tells each night and day in order, with who was dead at dawn and who was executed', () => {
		const s = scenario(CAST).newDay().execute('saint').dies('monk', 'imp').newDay();
		expect(told(s)).toEqual([
			{ stage: 'night 1', died: [] },
			{ stage: 'day 1', died: [], executed: ['saint'] },
			{ stage: 'night 2', died: ['monk'] },
			{ stage: 'day 2', died: [] }
		]);
	});

	it("keeps tonight's deaths until dawn", () => {
		const s = scenario(CAST).newDay().execute('saint').dies('monk', 'imp');
		expect(told(s)).toEqual([
			{ stage: 'night 1', died: [] },
			{ stage: 'day 1', died: [], executed: ['saint'] }
		]);
	});

	it('tells a death by day apart from the night, by when the night began here', () => {
		const s = scenario(CAST).newDay().dies('imp', 'slayer');
		expect(told(s).at(-1)).toEqual({ stage: 'day 1', died: ['imp'] });
		const later = s.newDay();
		// Nothing says when that day ended: a death then is told at dawn, as announced.
		expect(told(later).map((x) => x.died)).toEqual([[], [], ['imp'], []]);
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
		const s = scenario(CAST).newDay().execute('saint');
		const { entries, cursor } = s.session.log;
		const undone = { entries, cursor: cursor - 1 };
		const day = publicHistory({ log: undone, characters: s.characters }).stages.at(-1);
		expect(day).toMatchObject({ executed: [] });
	});

	it('says who is on the block today, and what the latest vote came to', () => {
		const four: SeatRef[] = ['chef', 'empath', 'monk', 'saint'];
		const s = vote(scenario(CAST).newDay(), 'chef', 'imp', four);
		expect(publicBlock(of(s))).toEqual({ seatId: s.seat('imp'), votes: 4 });
		expect(publicOutcome(of(s), 0)).toEqual({ result: 'on-the-block' });
		const later = vote(s, 'empath', 'monk', ['chef']);
		expect(publicBlock(of(later))).toEqual({ seatId: s.seat('imp'), votes: 4 });
		expect(publicOutcome(of(later), 1)).toEqual({ result: 'short', before: s.seat('imp') });
		expect(publicBlock(of(later.newDay()))).toBeUndefined();
	});

	it('shows the hands, the votes the table needed and what came of it', () => {
		const s = vote(scenario(CAST).newDay(), 'chef', 'saint', ['chef', 'empath']);
		const { seats, stages } = of(s);
		const at = (c: SeatRef) => seats.indexOf(s.seat(c));
		expect(stages.at(-1)).toMatchObject({
			nominations: [
				{
					by: at('chef'),
					of: at('saint'),
					votes: { hands: [at('chef'), at('empath')], count: 2, needed: 4 },
					result: 'short'
				}
			]
		});
		// Not counted yet: only who nominated whom.
		const open = of(scenario(CAST).newDay().nominate('chef', 'saint')).stages.at(-1);
		expect(open).toMatchObject({ nominations: [{ by: 0, of: 3 }] });
	});

	// https://wiki.bloodontheclocktower.com/Bureaucrat: the three votes are counted "out loud".
	it('counts a hand for what the table heard it was worth', () => {
		const s = scenario(['bureaucrat', ...CAST])
			.newDay()
			.reminder('empath', 'bureaucrat', '3 Votes');
		const day = of(vote(s, 'chef', 'saint', ['chef', 'empath'])).stages.at(-1);
		expect(day).toMatchObject({ nominations: [{ votes: { hands: [1, 2], count: 4 } }] });
	});

	// https://wiki.bloodontheclocktower.com/Bishop: "Only the Storyteller can nominate."
	it('names nobody for the Storyteller’s own nomination', () => {
		const s = scenario(['bishop', ...CAST]).newDay();
		const day = of(s.do((g) => ({ type: 'Nominate', nominee: g.seat('saint') }))).stages.at(-1);
		expect(day).toMatchObject({ nominations: [{ of: 4 }] });
		expect(JSON.stringify(day)).not.toContain('"by"');
	});
});

describe('what the town is never told', () => {
	it('no cause of death, character, reminder or ability', () => {
		const s = scenario(CAST)
			.newDay()
			.execute('saint')
			.reminder('empath', 'poisoner', 'Poisoned')
			.dies('monk', 'imp')
			.newDay()
			.do((g) => ({ type: 'UseAbility', seatId: g.seat('slayer'), characterId: 'slayer' }));
		const sent = JSON.stringify(of(s));
		for (const secret of [...CAST, 'Poisoned', 'demon', 'cause', 'ability', 'reminder'])
			expect(sent).not.toContain(secret);
	});

	// https://wiki.bloodontheclocktower.com/Organ_Grinder: votes with eyes closed, tally secret.
	it('the votes cast with eyes closed, even once the Organ Grinder is dead', () => {
		const cast = ['organgrinder', 'chef', 'empath', 'monk', 'imp'];
		const s = vote(scenario(cast).newDay(), 'chef', 'monk', ['chef', 'empath', 'imp']);
		const day = of(s.dies('organgrinder', 'imp').newDay()).stages[1];
		expect(day).toMatchObject({ nominations: [{ by: 1, of: 3, secret: true }] });
		expect(JSON.stringify(day)).not.toMatch(/hands|needed|result/);
	});

	// https://wiki.bloodontheclocktower.com/Zombuul: looks dead, still alive, so it counts among
	// the living for the Storyteller's votes needed only.
	it('that someone who looks dead is alive', () => {
		const cast = ['zombuul', 'chef', 'empath', 'monk', 'saint', 'slayer', 'poisoner'];
		const zombuul = scenario(cast).newDay().execute('zombuul').newDay();
		const chef = scenario(cast).newDay().execute('chef').newDay();
		const needed = (s: Scenario) => {
			const day = of(vote(s, 'monk', 'saint', ['monk'])).stages.at(-1)!;
			return day.kind === 'day' && day.nominations[0].votes?.needed;
		};
		expect(needed(zombuul)).toBe(needed(chef));
		expect(told(zombuul).map((x) => x.died)).toEqual([[], [], [], []]);
	});
});
