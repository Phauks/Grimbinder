/**
 * Pre-day reminders. Each official character's `dayReminders` lives in its rules block
 * (`data/rules/<id>.json`) and links its wiki page; the behaviour tests below cite the pages
 * they encode.
 */
import { describe, expect, it } from 'vitest';
import { testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import type { Character } from '#lib/core/data/types.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import {
	newGame,
	run as runCommands,
	testCharacters
} from '#lib/core/model/fixtures.test-support.ts';
import { impairmentOfLabel } from '#lib/core/rules/abilities/ability.ts';
import {
	aliveWords,
	dayReminders,
	daySentence,
	dayStateFromGame,
	type ReminderSegment,
	type DaySeat,
	type DayState
} from './day-reminders.ts';
import { renderReminder } from '#lib/core/item-tests/plain-text.ts';
import { type DayReminderOverride } from '#lib/core/model/overrides.ts';

const data = testGameData();
/** Official characters with something to watch by day, from their rules blocks. */
const DAY_REMINDER_ENTRIES = [...testGameRules()].flatMap(([id, rules]) => {
	const day = rules.dayReminders;
	if (!day?.reminders?.length && !day?.impairable) return [];
	return [{ id, impairable: day.impairable, reminders: day.reminders ?? [] }];
});
/** Official characters with nothing to watch by day, and why. */
const NO_DAY_RELEVANCE = Object.fromEntries(
	[...testGameRules()].flatMap(([id, rules]) =>
		rules.dayReminders?.none === undefined ? [] : [[id, rules.dayReminders.none]]
	)
);
const name = (id: string) => data.byId.get(id)?.name ?? id;
let n = 0;
const seat = (characterId: string, extra: Partial<DaySeat> = {}): DaySeat => ({
	seatId: `s${++n}`,
	characterId,
	dead: false,
	reminders: [],
	...extra
});
const token = (characterId: string, label: string) => ({ characterId, label });

function run(state: Partial<DayState> & Pick<DayState, 'seats'>, extra: Character[] = []) {
	const lookup = (id: string) => extra.find((c) => c.id === id) ?? data.byId.get(id);
	return dayReminders({ character: lookup, ...state });
}
function texts(state: Partial<DayState> & Pick<DayState, 'seats'>, extra: Character[] = []) {
	const lookup = (id: string) => extra.find((c) => c.id === id) ?? data.byId.get(id);
	return run(state, extra).groups.flatMap((g) =>
		g.reminders.map((r) => renderReminder(r.segments, (id) => lookup(id)?.name ?? id))
	);
}

describe('coverage', () => {
	it('considers every official character exactly once', () => {
		const curated = DAY_REMINDER_ENTRIES.map((e) => e.id);
		const quiet = Object.keys(NO_DAY_RELEVANCE);
		expect(new Set(curated).size).toBe(curated.length);
		expect(curated.filter((id) => quiet.includes(id))).toEqual([]);
		const all = new Set([...curated, ...quiet]);
		expect(data.characters.filter((c) => !all.has(c.id)).map((c) => c.id)).toEqual([]);
		expect([...all].filter((id) => !data.byId.has(id))).toEqual([]);
		// Trevor, 2026-10-23: the Taxidermist acts only at night, so it is not a day ability.
		expect(NO_DAY_RELEVANCE.taxidermist).toBe('night action');
	});

	it('names its character, and a target only with a reminder to find it by', () => {
		for (const entry of DAY_REMINDER_ENTRIES) {
			for (const spec of entry.reminders) {
				expect(
					spec.template.some((p) => 'self' in p),
					entry.id
				).toBe(true);
				if (spec.template.some((p) => 'target' in p))
					expect(spec.when?.reminder ?? spec.when?.nomineeChose, entry.id).toBeDefined();
			}
		}
	});

	it('names only reminder tokens the character really has', () => {
		for (const entry of DAY_REMINDER_ENTRIES) {
			const c = data.byId.get(entry.id)!;
			const tokens = [...c.reminders, ...c.remindersGlobal].map((t) => t.toLowerCase());
			for (const spec of entry.reminders) {
				for (const label of [spec.when?.reminder, spec.when?.noReminder]) {
					if (label) expect(tokens, `${entry.id}: ${label}`).toContain(label.toLowerCase());
				}
			}
		}
	});
});

describe('state-based reminders', () => {
	// Hexer
	it('shows who the Hexer has chosen, with player names when known', () => {
		const hexer = seat('hexer', { playerName: 'Sam' });
		const bookkeeper = seat('bookkeeper', {
			playerName: 'Alex',
			reminders: [token('hexer', 'Cursed')]
		});
		expect(texts({ seats: [hexer, bookkeeper] })).toEqual([
			'[Hexer · Sam] has chosen [Bookkeeper · Alex]'
		]);
		expect(texts({ seats: [seat('hexer'), seat('cardcounter')] })).toEqual([]);
	});

	// Whispering Canyon: the Storyteller picks the phrase.
	it('shows the Whispering Canyon’s phrase once the Storyteller entered it in prep', () => {
		const yagg = seat('whisperingcanyon');
		expect(texts({ seats: [yagg] })).toEqual(['[Whispering Canyon] secret phrase is (PHRASE)']);
		expect(
			texts({ seats: [yagg], prepValues: { 'whisperingcanyon.phrase': 'cheese and onion' } })
		).toEqual(['[Whispering Canyon] secret phrase is (cheese and onion)']);
	});

	// Stranger to Myself: the Storyteller decides the ability.
	it('shows the Stranger to Myself’s ability once the Storyteller wrote it', () => {
		const strangertomyself = seat('strangertomyself');
		expect(texts({ seats: [strangertomyself] })).toContain(
			'[Stranger to Myself] ability is (ABILITY)'
		);
		expect(
			texts({
				seats: [strangertomyself],
				prepValues: { 'strangertomyself.ability': 'learns a number' }
			})
		).toContain('[Stranger to Myself] ability is (learns a number)');
	});

	// Understudy and /Riverboat Captain (Trevor’s review wording)
	it('words the Understudy and Riverboat Captain reminders as reviewed', () => {
		const understudy = seat('understudy');
		const cardcounter = seat('cardcounter', { reminders: [token('understudy', 'Bluffing')] });
		expect(texts({ seats: [understudy, cardcounter] })).toEqual([
			'[Understudy] must be bluffing as [Card Counter] to gain their ability when they die.'
		]);
		expect(texts({ seats: [seat('riverboatcaptain')] })).toEqual([
			'[Riverboat Captain] cannot die.'
		]);
	});

	// Folk Hero
	it('shows the Folk Hero only while alive', () => {
		expect(texts({ seats: [seat('folkhero')] })).toEqual(['[Folk Hero] is alive']);
		expect(texts({ seats: [seat('folkhero', { dead: true })] })).toEqual([]);
	});

	// Gunfighter
	it('shows an unused Gunfighter shot, or instead that the Gunfighter is poisoned or drunk', () => {
		expect(texts({ seats: [seat('gunfighter')] })).toEqual(['[Gunfighter] has an unused shot']);
		const used = seat('gunfighter', { reminders: [token('gunfighter', 'No Ability')] });
		expect(texts({ seats: [used] })).toEqual([]);
		const poisoned = seat('gunfighter', { reminders: [token('apothecary', 'Poisoned')] });
		expect(texts({ seats: [poisoned, seat('apothecary')] })).toEqual([
			'[Gunfighter] is poisoned by [Apothecary]'
		]);
		// The Impostor thinks they are the Gunfighter, so `ability` finds them drunk.
		const thinksGunfighter = (seatId: string) => ({
			seatId,
			works: false,
			dead: false,
			impairments: [{ reason: 'drunk' as const, source: { characterId: 'impostor' } }]
		});
		expect(texts({ seats: [seat('gunfighter')], ability: thinksGunfighter })).toEqual([
			'[Gunfighter] is really the [Impostor]'
		]);
	});

	// Gunfighter
	it('says the Gunfighter has used their shot on the day they used it, and drops it after', () => {
		const shot = { reminderId: 'r1', characterId: 'gunfighter', label: 'No Ability' };
		const gunfighter = seat('gunfighter', { reminders: [shot] });
		const loner = seat('loner');
		expect(texts({ seats: [gunfighter, loner], usedToday: ['r1'] })).toEqual([
			'[Gunfighter] has used their shot'
		]);
		expect(texts({ seats: [gunfighter, loner], usedToday: [] })).toEqual([]);
	});

	it('gives every line hidden by the token Used places its used words, so the row stays put', () => {
		const missing = DAY_REMINDER_ENTRIES.flatMap(({ id, reminders }) => {
			const rules = testGameRules().get(id);
			const spent = rules?.dayUse?.spentToken ?? 'No Ability';
			const hasUsed =
				rules?.dayUse !== undefined || reminders.some((r) => r.when?.noReminder === 'No Ability');
			return reminders.some((r) => hasUsed && r.when?.noReminder === spent && r.used === undefined)
				? [id]
				: [];
		});
		expect(missing).toEqual([]);
	});

	it('reads Poisoned and Drunk tokens from any source', () => {
		expect(impairmentOfLabel('Poisoned')).toBe('poisoned');
		expect(impairmentOfLabel('Drunk 2')).toBe('drunk');
		expect(impairmentOfLabel('Everyone Is Drunk')).toBe('drunk');
		expect(impairmentOfLabel('Safe')).toBeUndefined();
	});

	// Tipster and /Stampede: no day tracking, so tokens decide.
	it('uses reminder tokens instead of day numbers', () => {
		expect(texts({ seats: [seat('tipster')] })).toEqual(['[Tipster] may juggle']);
		const juggled = seat('tipster', { reminders: [token('tipster', 'Correct')] });
		expect(texts({ seats: [juggled] })).toEqual([]);
		expect(texts({ seats: [seat('stampede')] })).toEqual([]);
		const day3 = seat('stampede', { reminders: [token('stampede', 'Day 3')] });
		expect(texts({ seats: [day3] })).toEqual(['[Stampede] is rioting']);
	});

	// Right Hand
	it('respects alive-player counts', () => {
		const seats = [seat('righthand'), seat('outlaw'), seat('cardcounter'), seat('pianoplayer')];
		expect(texts({ seats })).toEqual([]);
		expect(texts({ seats: [...seats, seat('deputy')] })).toEqual([
			'[Right Hand] is alive, 5 players alive'
		]);
		const six = [...seats, seat('deputy'), seat('bookkeeper')];
		expect(texts({ seats: six })).toEqual(['[Right Hand] is alive, 6 players alive']);
		// The count follows deaths.
		const oneDead = six.map((s) => (s.characterId === 'bookkeeper' ? { ...s, dead: true } : s));
		expect(texts({ seats: oneDead })).toEqual(['[Right Hand] is alive, 5 players alive']);
	});

	it('words one player alive in the singular', () => {
		expect(aliveWords(1)).toBe('1 player alive');
		expect(aliveWords(7)).toBe('7 players alive');
	});

	// Bungler
	it('shows dead-only triggers only when dead', () => {
		expect(texts({ seats: [seat('bungler')] })).toEqual([]);
		expect(texts({ seats: [seat('bungler', { dead: true })] })).toEqual(['[Bungler] is dead']);
	});

	// Ghost Rider
	it('uses the death cause, treating an unknown cause as uncertain', () => {
		const line = '[Ghost Rider] may nominate and vote twice';
		expect(texts({ seats: [seat('ghostrider', { dead: true, deathCause: 'demon' })] })).toEqual([
			line
		]);
		expect(texts({ seats: [seat('ghostrider', { dead: true, deathCause: 'outlaw' })] })).toEqual([
			line
		]);
		expect(texts({ seats: [seat('ghostrider', { dead: true, deathCause: 'execution' })] })).toEqual(
			[]
		);
		const unknown = run({ seats: [seat('ghostrider', { dead: true })] });
		expect(unknown.groups[0].reminders[0].uncertain).toBe(true);
	});

	// House Exceptions
	it('includes Fabled and Loric that are not seated', () => {
		expect(texts({ seats: [], ruleCharacters: ['houseexceptions'] })).toEqual([
			'[House Exceptions] is in play'
		]);
	});

	it('leaves out characters with no day relevance and seats with no character', () => {
		const empty: DaySeat = { seatId: 'x', dead: false, reminders: [] };
		expect(
			texts({ seats: [seat('cardcounter'), seat('outlaw'), seat('apothecary'), empty] })
		).toEqual([]);
	});

	it('groups reminders in a fixed order', () => {
		const { groups } = run({ seats: [seat('folkhero'), seat('gunfighter'), seat('newlywed')] });
		expect(groups.map((g) => g.group)).toEqual(['day-ability', 'nomination', 'execution-death']);
	});
});

describe('Storyteller overrides', () => {
	const hexer = seat('hexer', { playerName: 'Sam' });
	const cardcounter = seat('cardcounter', { reminders: [token('hexer', 'Cursed')] });
	const folkhero = seat('folkhero');
	const seats = [hexer, cardcounter, folkhero];
	const keys = run({ seats }).groups.flatMap((g) => g.reminders.map((r) => r.key));

	it('gives every generated reminder a stable, unique key', () => {
		expect(new Set(keys).size).toBe(keys.length);
		expect(run({ seats }).groups.flatMap((g) => g.reminders.map((r) => r.key))).toEqual(keys);
		expect(keys).toContain(`hexer#0@${hexer.seatId}>${cardcounter.seatId}`);
	});

	it('hides, edits and adds reminders', () => {
		const overrides: DayReminderOverride[] = [
			{ kind: 'hide', key: `folkhero#0@${folkhero.seatId}` },
			{
				kind: 'edit',
				key: `hexer#0@${hexer.seatId}>${cardcounter.seatId}`,
				text: 'cursed the Card Counter'
			},
			{
				kind: 'add',
				key: 'custom-1',
				group: 'announcement',
				text: 'Remind everyone of the house rule'
			},
			{
				kind: 'add',
				key: 'custom-2',
				group: 'vote',
				text: 'is voting twice',
				seatId: cardcounter.seatId
			}
		];
		const result = run({ seats, overrides });
		const lines = result.groups.flatMap((g) =>
			g.reminders.map((r) => renderReminder(r.segments, name))
		);
		expect(lines).toEqual([
			'[Hexer · Sam] cursed the Card Counter',
			'[Card Counter] is voting twice',
			'Remind everyone of the house rule'
		]);
		expect(result.hidden.map((r) => r.key)).toEqual([`folkhero#0@${folkhero.seatId}`]);
		expect(result.groups.flatMap((g) => g.reminders.map((r) => r.overridden))).toEqual([
			'edited',
			'added',
			'added'
		]);
	});
});

// Defence Counsel: each nominee chooses a player, who is mad the
// nominee is good; one madness line per nomination whose nominee chose.
describe('Defence Counsel', () => {
	it('shows who each nominee chose, mad that the nominee is good', () => {
		const cardcounter = seat('cardcounter', { playerName: 'Ana' });
		const deputy = seat('deputy', { playerName: 'Ben' });
		const outlaw = seat('outlaw', { playerName: 'Cat' });
		const result = run({
			seats: [cardcounter, deputy, outlaw],
			ruleCharacters: ['defencecounsel'],
			nominationChoices: [{ nominee: outlaw.seatId, chosen: deputy.seatId }]
		});
		const madness = result.groups.find((g) => g.group === 'madness')!.reminders;
		expect(madness).toHaveLength(1);
		expect(madness[0].target).toBe(deputy.seatId);
		expect(renderReminder(madness[0].segments, name)).toBe(
			'[Defence Counsel] [Deputy · Ben] is bluffing [Outlaw · Cat] is good'
		);
		const none = run({ seats: [cardcounter, deputy, outlaw], ruleCharacters: ['defencecounsel'] });
		expect(none.groups.some((g) => g.group === 'madness')).toBe(false);
	});

	it('reads the choices from today’s nominations', () => {
		const { session, ctx, seats } = newGame(3);
		let s = runCommands(session, ctx, { type: 'Nominate', nominator: seats[0], nominee: seats[1] });
		const entryId = s.game.today.entries[0].entryId;
		s = runCommands(s, ctx, { type: 'ChooseForNomination', entryId, chosen: seats[2] });
		expect(
			dayStateFromGame(s.game, data.byId.get.bind(data.byId), undefined, data.byId)
				.nominationChoices
		).toEqual([{ nominee: seats[1], chosen: seats[2] }]);
	});

	it('needs nomineeChose for a nominee segment', () => {
		const issues = new Issues();
		parseCharacterRules(
			{
				dayReminders: {
					reminders: [{ group: 'madness', template: [{ self: true }, { nominee: true }] }]
				}
			},
			'x',
			issues
		);
		expect(issues.list).toContain(
			'x.dayReminders.reminders[0].when.nomineeChose: a nominee segment needs nomineeChose'
		);
	});
});

describe('homebrew', () => {
	const custom: Character = {
		id: 'heckler',
		name: 'Heckler',
		type: 'outsider',
		ability:
			'Each day, you may publicly heckle a player. If you are executed, you might not die. [+1 Outsider]',
		setup: true,
		reminders: [],
		remindersGlobal: [],
		special: [{ type: 'vote', name: 'multiplier', value: 2 }]
	};

	it('is auto-detected from ability text and special', () => {
		const reminders = run({ seats: [seat('heckler')] }, [custom]).groups.flatMap(
			(g) => g.reminders
		);
		expect(reminders.every((r) => r.autoDetected)).toBe(true);
		expect(reminders.map((r) => r.group)).toEqual(['day-ability', 'vote', 'execution-death']);
		expect(renderReminder(reminders[0].segments, name)).toBe('[heckler] may act today');
	});

	// The Drunk's and the Banjo Player's rules blocks, given to custom characters.
	it('reads impairments from a custom character’s rules block', () => {
		const sot: Character = {
			id: 'sot',
			name: 'Sot',
			type: 'outsider',
			ability: 'You think you are a Townsfolk, but you are drunk.',
			setup: false,
			reminders: [],
			remindersGlobal: ['Drunk'],
			special: [],
			rules: { impairs: { self: { reason: 'drunk' } } }
		};
		const bard: Character = {
			...sot,
			id: 'bard',
			name: 'Bard',
			type: 'townsfolk',
			ability: 'When a Minion dies by execution, all other players are drunk until tomorrow.',
			reminders: ['All Drunk'],
			remindersGlobal: [],
			rules: { impairs: { tokens: { 'All Drunk': { reason: 'drunk', on: 'others' } } } }
		};
		const gunfighter = seat('gunfighter', { reminders: [token('sot', 'Drunk')] });
		expect(texts({ seats: [gunfighter] }, [sot])).toEqual(['[Gunfighter] is really the [Sot]']);
		const own = seat('bard', { reminders: [token('bard', 'All Drunk')] });
		expect(texts({ seats: [own] }, [bard]).some((t) => t.includes('impostor'))).toBe(false);
	});

	it('treats a homebrew copy of an official id as homebrew', () => {
		const copy = {
			...data.byId.get('cardcounter')!,
			rules: undefined,
			ability: 'Each day, publicly cook.'
		};
		expect(texts({ seats: [seat('cardcounter')] }, [copy])).toEqual([
			'[Card Counter] may act today'
		]);
	});

	// A custom character's own `dayReminders` work as an official one's: the Riverboat Captain's
	// "cannot die" and the Peeping Tom's registration for
	// the Newlywed.
	const parse = (raw: unknown, reminders: string[] = []) =>
		parseCharacterRules(raw, 'rules', new Issues(), reminders);
	const deckhand: Character = {
		id: 'deckhand',
		name: 'Deckhand',
		type: 'townsfolk',
		ability: 'You can not die.',
		setup: false,
		reminders: ['Marked'],
		remindersGlobal: [],
		special: [],
		rules: parse(
			{
				dayReminders: {
					impairable: true,
					reminders: [
						{ group: 'execution-death', template: [{ self: true }, { text: 'cannot die.' }] },
						{
							group: 'nomination',
							template: [{ self: true }, { text: 'has marked' }, { target: true }],
							when: { reminder: 'Marked' }
						}
					],
					interactions: [
						{
							other: 'newlywed',
							group: 'nomination',
							text: 'may register as a Citizen if they nominate',
							otherNoReminder: 'No Ability'
						}
					]
				}
			},
			['Marked']
		)
	};

	it('shows a custom character’s own day reminders, not guessed ones', () => {
		const seats = [
			seat('deckhand'),
			seat('newlywed', { playerName: 'Vi', reminders: [token('deckhand', 'Marked')] })
		];
		const reminders = run({ seats }, [deckhand]).groups.flatMap((g) => g.reminders);
		expect(reminders.every((r) => !r.autoDetected)).toBe(true);
		expect(texts({ seats }, [deckhand])).toEqual([
			'[Deckhand] has marked [Newlywed · Vi]',
			'[Newlywed · Vi] has not been nominated',
			'[Deckhand] may register as a Citizen if they nominate [Newlywed · Vi]',
			'[Deckhand] cannot die.'
		]);
		const poisoned = seat('deckhand', { reminders: [token('apothecary', 'Poisoned')] });
		expect(texts({ seats: [poisoned] }, [deckhand])).toEqual([
			'[Deckhand] is poisoned by [Apothecary]'
		]);
	});

	it('shows nothing for a custom character whose rules say it has nothing by day', () => {
		const quiet = {
			...custom,
			id: 'mute',
			rules: parse({ dayReminders: { none: 'night action' } })
		};
		expect(texts({ seats: [seat('mute')] }, [quiet])).toEqual([]);
	});

	it('reports a malformed dayReminders block', () => {
		const issues = new Issues();
		parseCharacterRules(
			{
				dayReminders: {
					impairable: 'yes',
					none: 'night action',
					reminders: [
						{ group: 'lunch', template: [{ self: true }] },
						{ group: 'vote', template: [{ target: true }] },
						{ group: 'vote', template: [{ self: true }], when: { reminder: 'Hat', self: 'asleep' } }
					],
					interactions: [{ group: 'vote', text: 'x' }]
				}
			},
			'rules',
			issues,
			['Bluffing']
		);
		expect(issues.list.map((i) => i.split(': ')[0])).toEqual([
			'rules.dayReminders.impairable',
			'rules.dayReminders.reminders[0].group',
			'rules.dayReminders.reminders[2].when.self',
			'rules.dayReminders.reminders[2].when.reminder',
			'rules.dayReminders.interactions[0].other'
		]);
		// Once the shape is right, settings that must go together are checked too.
		const together = new Issues();
		parseCharacterRules(
			{
				dayReminders: {
					none: 'night action',
					reminders: [{ group: 'vote', template: [{ target: true }] }]
				}
			},
			'rules',
			together,
			['Bluffing']
		);
		expect(together.list.map((i) => i.split(': ')[0])).toEqual([
			'rules.dayReminders.reminders[0].when.reminder',
			'rules.dayReminders.none'
		]);
	});
});

describe('impaired abilities', () => {
	/** Seats for an entry: the character, a carrier for each reminder it watches, and fillers. */
	function cast(id: string, selfReminders: { characterId: string; label: string }[]) {
		const entry = DAY_REMINDER_ENTRIES.find((e) => e.id === id)!;
		const self = seat(id, { reminders: selfReminders });
		const carriers = entry.reminders.flatMap((spec) =>
			spec.when?.reminder
				? [seat('cardcounter', { reminders: [token(id, spec.when.reminder)] })]
				: []
		);
		const fillers = Array.from({ length: 5 }, () => seat('cardcounter'));
		return { self, seats: [self, ...carriers, ...fillers] };
	}

	// Glossary: a drunk or poisoned player has no
	// ability, so its normal lines would be wrong; Riverboat Captain
	it('shows exactly one line for an impaired character: the impaired one replaces the rest', () => {
		const impairable = DAY_REMINDER_ENTRIES.filter((e) => e.impairable);
		expect(impairable.map((e) => e.id)).toEqual(
			expect.arrayContaining(['riverboatcaptain', 'whisperingcanyon'])
		);
		for (const e of impairable) {
			const alive = (key: string) => {
				const index = Number(/#(\d+)@/.exec(key)?.[1]);
				return (e.reminders[index]?.when?.self ?? 'alive') === 'alive';
			};
			for (const label of ['Poisoned', 'Drunk']) {
				const source = label === 'Drunk' ? 'riverboatcaptain' : 'apothecary';
				const { self, seats } = cast(e.id, [token(source, label)]);
				const reminders = run({ seats }).groups.flatMap((g) => g.reminders);
				const normal = reminders.filter(
					(r) => r.characterId === e.id && /#\d+@/.test(r.key) && alive(r.key)
				);
				const impaired = reminders.filter(
					(r) => r.key === `${e.id}#${label.toLowerCase()}@${self.seatId}`
				);
				expect(normal, `${e.id} ${label}`).toEqual([]);
				expect(impaired, `${e.id} ${label}`).toHaveLength(1);
			}
			// Unimpaired, no impaired line shows.
			const { seats } = cast(e.id, []);
			const keys = run({ seats }).groups.flatMap((g) => g.reminders.map((r) => r.key));
			expect(
				keys.some((k) => /#(poisoned|drunk|no-ability)@/.test(k)),
				e.id
			).toBe(false);
		}
	});

	it('the Riverboat Captain: "cannot die" or "is poisoned", never both', () => {
		expect(texts({ seats: [seat('riverboatcaptain')] })).toEqual([
			'[Riverboat Captain] cannot die.'
		]);
		const poisoned = seat('riverboatcaptain', { reminders: [token('apothecary', 'Poisoned')] });
		expect(texts({ seats: [poisoned] })).toEqual([
			'[Riverboat Captain] is poisoned by [Apothecary]'
		]);
		const both = seat('riverboatcaptain', {
			reminders: [token('apothecary', 'Poisoned'), token('riverboatcaptain', 'Drunk')]
		});
		expect(texts({ seats: [both] })).toEqual([
			'[Riverboat Captain] is poisoned by [Apothecary] and drunk by [Riverboat Captain]'
		]);
	});

	// Banjo Player: the Banjo Player's own token does not make
	// the Banjo Player drunk.
	it('does not read the Banjo Player’s "Everyone Is Drunk" as the Banjo Player being drunk', () => {
		const banjoplayer = seat('banjoplayer', {
			reminders: [token('banjoplayer', 'Everyone Is Drunk')]
		});
		expect(texts({ seats: [banjoplayer] })).toEqual([
			'[Banjo Player] is alive',
			'[Banjo Player] has made everyone drunk'
		]);
	});

	// Temperance Speaker
	it('says a Minion the Temperance Speaker chose has no ability, naming the Temperance Speaker', () => {
		const { session, ctx, seats } = newGame(['Ana', 'Ben', 'Cat', 'Dev']);
		const g = runCommands(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'temperancespeaker' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'hexer' },
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'peepingtom' },
			{ type: 'AssignCharacter', seatId: seats[3], characterId: 'plaguerider' },
			{ type: 'AddReminder', seatId: seats[1], reminder: token('temperancespeaker', 'No Ability') },
			{ type: 'AddReminder', seatId: seats[2], reminder: token('temperancespeaker', 'No Ability') }
		).game;
		const state = dayStateFromGame(g, (id) => testCharacters.get(id), undefined, testCharacters);
		const lines = dayReminders(state).groups.flatMap((gr) =>
			gr.reminders.map((r) => renderReminder(r.segments, name))
		);
		expect(lines).toContain('[Hexer · Ben] has no ability from [Temperance Speaker · Ana]');
		// The Peeping Tom has nothing to watch by day, but losing its ability is worth saying.
		expect(lines).toContain('[Peeping Tom · Cat] has no ability from [Temperance Speaker · Ana]');
		expect(lines.some((l) => l.startsWith('[Hexer · Ben] has chosen'))).toBe(false);
	});
});

// Understudy
describe('Understudy', () => {
	it('stops asking the Understudy to be mad once the Mad player is dead', () => {
		const understudy = seat('understudy');
		const mad = seat('cardcounter', { reminders: [token('understudy', 'Bluffing')] });
		expect(texts({ seats: [understudy, mad] })).toEqual([
			'[Understudy] must be bluffing as [Card Counter] to gain their ability when they die.'
		]);
		expect(texts({ seats: [understudy, { ...mad, dead: true }] })).toEqual([]);
	});
});

describe('registration interactions', () => {
	it('the living Peeping Tom may register as a Townsfolk for the Newlywed (Peeping Tom, /Newlywed)', () => {
		const lines = texts({ seats: [seat('peepingtom'), seat('newlywed', { playerName: 'Vi' })] });
		expect(lines).toContain(
			'[Peeping Tom] may register as a Citizen if they nominate [Newlywed · Vi]'
		);
	});

	it('not once the Newlywed’s ability is used, the Peeping Tom is dead or poisoned', () => {
		const used = texts({
			seats: [
				seat('peepingtom'),
				seat('newlywed', { reminders: [token('newlywed', 'No Ability')] })
			]
		});
		expect(used.some((l) => l.startsWith('[Peeping Tom] may register'))).toBe(false);
		const dead = texts({ seats: [seat('peepingtom', { dead: true }), seat('newlywed')] });
		expect(dead.some((l) => l.startsWith('[Peeping Tom] may register'))).toBe(false);
		const poisoned = texts({
			seats: [
				seat('peepingtom', { reminders: [token('apothecary', 'Poisoned')] }),
				seat('newlywed')
			]
		});
		expect(poisoned.some((l) => l.startsWith('[Peeping Tom] may register'))).toBe(false);
	});

	it('the Loner may register as the Demon for the Gunfighter and the Battering Ram (Loner, /Gunfighter, /Battering Ram)', () => {
		const lines = texts({ seats: [seat('loner'), seat('gunfighter'), seat('batteringram')] });
		expect(lines).toContain('[Loner] may register as the Beast if shot by [Gunfighter]');
		expect(lines).toContain('[Loner] may register as the Beast if nominated by [Battering Ram]');
	});

	it('nominations for the Newspaper Editor', () => {
		const lines = texts({ seats: [seat('loner'), seat('peepingtom'), seat('newspapereditor')] });
		expect(lines).toContain(
			'[Loner] may register as a Henchman when nominating, for [Newspaper Editor]'
		);
		expect(lines).toContain(
			'[Peeping Tom] may register as not a Henchman when nominating, for [Newspaper Editor]'
		);
	});
});

describe('daySentence', () => {
	const badge = (characterId: string): ReminderSegment => ({
		kind: 'character',
		ref: { characterId }
	});
	const words = (text: string): ReminderSegment => ({ kind: 'text', text });
	const shown = (segments: ReminderSegment[]) => {
		const { segments: out, stop } = daySentence(segments);
		return renderReminder(out) + (stop ? '.' : '');
	};

	// Trevor (2026-10-18): the day view's lines are proper sentences.
	it('opens with a capital and ends with a full stop', () => {
		expect(shown([words('is alive')])).toBe('Is alive.');
		expect(shown([words('cannot die.')])).toBe('Cannot die.');
		expect(shown([words('may kill before nominations?')])).toBe('May kill before nominations?');
	});

	it('keeps the verb lower case after a leading badge, and stops after a trailing one', () => {
		expect(shown([badge('folkhero'), words('is alive')])).toBe('[folkhero] is alive.');
		const { segments, stop } = daySentence([words('has chosen'), badge('bookkeeper')]);
		expect(segments[0]).toEqual(words('Has chosen'));
		expect(stop).toBe(true);
	});

	it('makes every curated line a sentence, the character heading left out', () => {
		for (const entry of DAY_REMINDER_ENTRIES) {
			for (const spec of entry.reminders) {
				const segments = spec.template.map((t): ReminderSegment =>
					'text' in t
						? words(t.text)
						: 'value' in t
							? { kind: 'value', characterId: entry.id, key: t.value, placeholder: t.placeholder }
							: badge(entry.id)
				);
				const line = segments[0]?.kind === 'character' ? segments.slice(1) : segments;
				const text = shown(line);
				expect(text, entry.id).toMatch(/^[A-Z[(]/);
				expect(text, entry.id).toMatch(/[.!?]$/);
			}
		}
	});
});
