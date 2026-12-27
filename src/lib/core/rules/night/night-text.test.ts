/** Night text markup drawn as tokens, and a character's own fuller text. */
import { describe, expect, it } from 'vitest';
import type { Character } from '#lib/core/data/types.ts';
import type { ReminderPlaceholder } from '#lib/core/data/parts/reminder-placeholders.ts';
import { testGameCharacter, testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import { characterNames } from '#lib/core/rules/character-names.ts';
import {
	rowsOnLines,
	FULL_NIGHT_INSTRUCTIONS,
	SHOW_DIFFERS_FROM_SOURCE,
	nightTextFor,
	nightTextSegments,
	nightTextSteps,
	nightTextStepLines,
	placeholdersFor,
	stepNightText
} from './night-text.ts';
import { nightTextPlain } from '#lib/core/item-tests/plain-text.ts';
import { MARKER_TEXT } from './night-order.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';

const data = testGameData();
const names = characterNames(data.characters);
const name = (id: string) => data.byId.get(id)?.name ?? id;
/** Each `:reminder:` mapping, keyed `<characterId>:<first|other>`. */
const REMINDER_PLACEHOLDERS: Record<string, readonly unknown[]> = Object.fromEntries(
	[...testGameRules()].flatMap(([id, rules]) =>
		(['first', 'other'] as const).flatMap((night) => {
			const list = rules.reminderPlaceholders?.[night];
			return list ? [[`${id}:${night}`, list]] : [];
		})
	)
);

/** The text for a night, with its mapping and names, as plain text. */
const plain = (id: string, night: 'first' | 'other' = 'other') => {
	const c = testGameCharacter(id);
	const text = night === 'first' ? c.firstNightReminder! : c.otherNightReminder!;
	const placeholders = placeholdersFor(c, night);
	return nightTextPlain(
		nightTextSegments(text, c, { names, ...(placeholders ? { placeholders } : {}) }),
		name
	);
};

/** Texts whose `:reminder:` the game's file doesn't say the token of yet; this list only shrinks. */
const UNMAPPED_TODO = [
	'almanacseller:other',
	'mailcarrier:other',
	'bountyposter:other',
	'musicalchairs:first',
	'musicalchairs:other',
	'crossexaminer:other',
	'catwithninelives:other',
	'domino:other',
	'mailrobber:first',
	'mailrobber:other',
	'debtor:other',
	'closequarters:other',
	'hostagetaker:other'
];

const placeholderCount = (text: string | undefined) => text?.match(/:reminder:/g)?.length ?? 0;

describe('nightTextSegments', () => {
	it('draws a mapped placeholder as the token it means, placed', () => {
		expect(plain('hexer')).toBe('They pick a player to curse. [+Cursed]');
	});

	it('maps each placeholder in turn when there are several', () => {
		expect(plain('landlady')).toBe(
			'They pick two players to keep safe tonight. You choose which one is drunk. [+Safe] [+Safe] [+Drunk]'
		);
		expect(plain('distiller')).toBe(
			'They may name a character, which is drunk from now on for three nights and days. [+Drunk 1] [+No Ability]'
		);
		expect(plain('owndoctor')).toBe(
			'They may pick a dead player. If that player is a Citizen, they are alive again. [+Alive] [+No Ability]'
		);
	});

	it('maps the Rattlesnake’s second placeholder to the death and the Poisoned token coming off', () => {
		expect(plain('rattlesnake')).toBe(
			'They pick a player to poison. [+Poisoned] Whoever was poisoned before dies, and is healthy again. [+Dead] [-Poisoned]'
		);
	});

	it('joins alternatives with “or”', () => {
		expect(plain('coffeewagon', 'first')).toContain('[+Sober & Healthy] or [+Acts Twice]');
	});

	it('draws *WORD* as the character’s own token, an info token, the death marker or a character', () => {
		expect(plain('privateeye', 'first')).toContain(
			'then the players marked [Henchman] and [Wrong], in any order.'
		);
		expect(plain('jailer')).toContain('show «This character selected you», the {Jailer} token');
		const cattlebaron = nightTextSegments(
			'Show the *THIS PLAYER IS* & *Cattle Baron* tokens. *DEAD*',
			{
				reminders: [],
				remindersGlobal: []
			},
			{ names }
		);
		expect(nightTextPlain(cattlebaron, name)).toBe(
			'Show the «This player is» & {Cattle Baron} tokens. [Dead]'
		);
	});

	it('leaves an unmapped placeholder generic, listing the options', () => {
		const segments = nightTextSegments('Do it. :reminder:', {
			reminders: ['Grandchild', 'Dead'],
			remindersGlobal: []
		});
		expect(segments).toEqual([
			{ kind: 'text', text: 'Do it. ' },
			{ kind: 'reminder', options: ['Grandchild', 'Dead'] }
		]);
	});

	it('does not guess, even when the character has a single token', () => {
		const hexer = testGameCharacter('hexer');
		expect(nightTextPlain(nightTextSegments(hexer.otherNightReminder!, hexer))).toBe(
			'They pick a player to curse. [reminder: Cursed]'
		);
	});

	it('marks tokens placed during prep', () => {
		const ft = testGameCharacter('cardreader');
		const segments = nightTextSegments(ft.firstNightReminder!, ft, { prepTokens: ['Red Herring'] });
		expect(segments).toContainEqual({
			kind: 'reminder',
			label: 'Red Herring',
			options: ['Red Herring'],
			prep: true,
			named: true
		});
	});

	it('marks a token the sentence names, never a :reminder: placeholder', () => {
		const ft = testGameCharacter('cardreader');
		expect(nightTextSegments(ft.firstNightReminder!, ft)).toContainEqual({
			kind: 'reminder',
			label: 'Red Herring',
			options: ['Red Herring'],
			named: true
		});
		const placed = nightTextSegments('Mark them. :reminder:', ft, {
			placeholders: [{ tokens: [{ label: 'Red Herring', action: 'place' }] }]
		});
		expect(placed.at(-1)).toEqual({
			kind: 'reminder',
			label: 'Red Herring',
			options: ['Red Herring'],
			action: 'place'
		});
	});

	it('leaves no raw markup in any of the game’s night text', () => {
		for (const c of data.characters) {
			for (const night of ['first', 'other'] as const) {
				const text = night === 'first' ? c.firstNightReminder : c.otherNightReminder;
				if (!text || UNMAPPED_TODO.includes(`${c.id}:${night}`)) continue;
				const placeholders = placeholdersFor(c, night);
				const out = nightTextPlain(
					nightTextSegments(text, c, { names, ...(placeholders ? { placeholders } : {}) })
				);
				expect(out, c.id).not.toMatch(/:reminder:|\*|reminder:/);
			}
		}
	});
});

describe('reminderPlaceholders', () => {
	it('maps every :reminder: in the night text, with the same count per text', () => {
		const expected = new Map<string, number>();
		for (const c of data.characters) {
			for (const night of ['first', 'other'] as const) {
				const n = placeholderCount(night === 'first' ? c.firstNightReminder : c.otherNightReminder);
				if (n > 0 && !UNMAPPED_TODO.includes(`${c.id}:${night}`))
					expected.set(`${c.id}:${night}`, n);
			}
		}
		const mapped = new Map(
			Object.entries(REMINDER_PLACEHOLDERS)
				.filter(([key]) => !UNMAPPED_TODO.includes(key))
				.map(([key, list]) => [key, list.length])
		);
		expect(mapped).toEqual(expected);
		expect(expected.size).toBeGreaterThan(100);
	});

	it('only names the character’s own reminder tokens', () => {
		for (const [key, list] of Object.entries(REMINDER_PLACEHOLDERS)) {
			const c = testGameCharacter(key.split(':')[0]);
			const own = new Set([...c.reminders, ...c.remindersGlobal]);
			for (const p of list as ReminderPlaceholder[]) {
				expect(p.tokens.length, key).toBeGreaterThan(0);
				for (const t of p.tokens) expect(own.has(t.label), `${key}: ${t.label}`).toBe(true);
			}
		}
	});
});

describe('a character’s own night text', () => {
	const hexer = testGameCharacter('hexer');
	const source = hexer.otherNightReminder!;
	const written = (nightText: object): Character => ({
		...hexer,
		rules: { ...hexer.rules, nightText }
	});

	it('shows a reviewed text in place of the one the character came with', () => {
		const text = 'The Hexer chooses a player. :reminder:';
		const c = written({ other: { reviewed: { text, reason: 'Shorter.' } } });
		const shown = nightTextFor(c, 'other');
		expect(shown).toMatchObject({ text, source });
		expect(shown?.placeholders).toEqual(placeholdersFor(hexer, 'other'));
	});

	it('keeps the fuller text and the Differs marker parked', () => {
		expect(FULL_NIGHT_INSTRUCTIONS).toBe(false);
		expect(SHOW_DIFFERS_FROM_SOURCE).toBe(false);
		const full = { text: 'Move [Cursed] to the player they choose.', reason: 'Names the token.' };
		const c = written({ other: { full } });
		expect(nightTextFor(c, 'other')).toEqual({
			text: source,
			source,
			placeholders: placeholdersFor(hexer, 'other')
		});
		// With the flag on, the parked text would be used.
		expect(nightTextFor(c, 'other', { full: true })?.text).toBe(full.text);
	});

	it('shows a Storyteller’s edit as it is, and a homebrew character’s own text', () => {
		const gm = testGameCharacter('godparent');
		expect(nightTextFor(gm, 'other', { text: 'My own words.' })).toEqual({
			text: 'My own words.',
			source: gm.otherNightReminder
		});
		const homebrew: Character = { ...gm };
		delete homebrew.rules;
		expect(nightTextFor(homebrew, 'other')?.text).toBe(gm.otherNightReminder);
	});

	// A custom character's own `reminderPlaceholders` map its own text, as the Hexer's map
	// the game's (the chosen player is Cursed).
	it('maps a homebrew character’s own :reminder: with its own rule', () => {
		const hedgewitch: Character = {
			...testGameCharacter('hexer'),
			id: 'hedgewitch',
			name: 'Hedge Hexer',
			reminders: ['Hexed'],
			otherNightReminder: 'The Hedge Hexer chooses a player. :reminder:',
			rules: parseCharacterRules(
				{ reminderPlaceholders: { other: [{ tokens: [{ label: 'Hexed', action: 'place' }] }] } },
				'hedgewitch',
				new Issues(),
				['Hexed']
			)
		};
		const resolved = nightTextFor(hedgewitch, 'other');
		expect(resolved?.placeholders).toEqual([{ tokens: [{ label: 'Hexed', action: 'place' }] }]);
		expect(
			nightTextPlain(
				nightTextSegments(resolved!.text, hedgewitch, { placeholders: resolved!.placeholders }),
				name
			)
		).toBe('The Hedge Hexer chooses a player. [+Hexed]');
		// Someone else's text: the mapping does not apply.
		expect(
			nightTextFor(hedgewitch, 'other', { text: 'Mine. :reminder:' })?.placeholders
		).toBeUndefined();
	});

	it('reports a malformed nightText rule', () => {
		const issues = new Issues();
		parseCharacterRules(
			{
				nightText: {
					dusk: {},
					first: { reviewed: { text: 'Wake them.' }, draft: { text: 'x', reason: 'y' } },
					other: { full: { text: 'Do it. :reminder:', reason: 'Names the token.' } }
				}
			},
			'rules',
			issues
		);
		expect(issues.list.map((i) => i.split(': ')[0])).toEqual([
			'rules.nightText.dusk',
			'rules.nightText.first.draft',
			'rules.nightText.first.reviewed.reason'
		]);
		// Once the shape is right, full text naming no token is reported too.
		const full = new Issues();
		parseCharacterRules(
			{ nightText: { other: { full: { text: 'Do it. :reminder:', reason: 'Names it.' } } } },
			'rules',
			full
		);
		expect(full.list).toEqual([
			'rules.nightText.other.full.text: uses :reminder:; name the token instead'
		]);
	});

	it('reports a malformed reminderPlaceholders rule', () => {
		const issues = new Issues();
		parseCharacterRules(
			{
				reminderPlaceholders: {
					dusk: [],
					other: [
						{ tokens: [] },
						{ tokens: [{ label: 'Cursed', action: 'move' }] },
						{ tokens: [{ label: 'Nope', action: 'place' }], either: 'yes' }
					]
				}
			},
			'rules',
			issues,
			['Cursed']
		);
		expect(issues.list.map((i) => i.split(': ')[0])).toEqual([
			'rules.reminderPlaceholders.dusk',
			'rules.reminderPlaceholders.other[1].tokens[0].action',
			'rules.reminderPlaceholders.other[2].tokens[0].label',
			'rules.reminderPlaceholders.other[2].either'
		]);
		// Once the shape is right, a placeholder with no tokens is reported too.
		const empty = new Issues();
		parseCharacterRules({ reminderPlaceholders: { other: [{ tokens: [] }] } }, 'rules', empty);
		expect(empty.list).toEqual([
			'rules.reminderPlaceholders.other[0].tokens: expected a list of tokens'
		]);
	});
});

/** The text for a night as steps, each line plain. */
const steps = (id: string, night: 'first' | 'other' = 'other') => {
	const c = testGameCharacter(id);
	const text = night === 'first' ? c.firstNightReminder! : c.otherNightReminder!;
	const placeholders = placeholdersFor(c, night);
	const out = nightTextSteps(
		nightTextSegments(text, c, { names, ...(placeholders ? { placeholders } : {}) })
	);
	const line = (l: Parameters<typeof nightTextPlain>[0]) => nightTextPlain(l, name);
	return {
		lines: out.lines.map(line),
		branches: out.branches.map((b) => ({ condition: line(b.condition), lines: b.lines.map(line) }))
	};
};

describe('nightTextSteps', () => {
	it('puts each sentence on its own line, with the token that follows it', () => {
		expect(steps('stagemanager')).toEqual({
			lines: [
				'They pick a player and a good character. [+Bluffing]',
				'Let them sleep.',
				'Wake that player and show «This character selected you», the {Stage Manager} token, then the character they must claim to be.'
			],
			branches: []
		});
	});

	it('opens a branch at an "If ...:" sentence, with the rest of the text in it', () => {
		expect(steps('taxidermist')).toEqual({
			lines: ['They pick a player and a character.'],
			branches: [
				{
					condition: 'If nobody has that character',
					lines: [
						'Let the {Taxidermist} sleep.',
						'Wake that player and show «You are» with their new token.'
					]
				}
			]
		});
	});

	it('keeps an unmarked reminder’s place before the condition', () => {
		const rider = steps('ponyexpressrider');
		expect(rider.lines).toHaveLength(1);
		expect(rider.branches.map((b) => b.condition)).toEqual(["If it's the {Runaway Heiress}"]);
	});

	it('keeps an "If" sentence without a colon as one line', () => {
		expect(steps('jackofalltrades').branches).toEqual([]);
		expect(steps('jackofalltrades').lines[1]).toMatch(
			/^If that changes how they play, trade their token for it\./
		);
	});

	it('never changes the words of any of the game’s night text', () => {
		for (const c of data.characters)
			for (const night of ['first', 'other'] as const) {
				const text = night === 'first' ? c.firstNightReminder : c.otherNightReminder;
				if (!text) continue;
				const placeholders = placeholdersFor(c, night);
				const segments = nightTextSegments(text, c, {
					names,
					...(placeholders ? { placeholders } : {})
				});
				const out = nightTextSteps(segments);
				const words = (t: string) => t.replace(/[\s:]+/g, ' ').trim();
				const joined = [
					...out.lines.map((l) => nightTextPlain(l)),
					...out.branches.flatMap((b) => [
						nightTextPlain(b.condition),
						...b.lines.map((l) => nightTextPlain(l))
					])
				].join(' ');
				expect(words(joined), `${c.id}:${night}`).toBe(words(nightTextPlain(segments)));
				for (const l of [...out.lines, ...out.branches.flatMap((b) => b.lines)])
					expect(l.length, `${c.id}:${night}`).toBeGreaterThan(0);
			}
	});

	it("lays out a marker step's text the same way as a character's", () => {
		// Minion info, Demon info, Dusk and Dawn go through the same lines (Trevor, 2026-11-06:
		// "treated like character with the night order steps").
		for (const [id, text] of Object.entries(MARKER_TEXT))
			for (const night of ['first', 'other'] as const) {
				const out = stepNightText({ reminder: text[night] }, night);
				expect(out, `${id}:${night}`).toBeDefined();
				const joined = nightTextStepLines(out!)
					.map((l) => nightTextPlain(l))
					.join(' ');
				expect(joined, `${id}:${night}`).toBe(text[night]);
			}
		expect(
			stepNightText({ reminder: MARKER_TEXT.dawn.first })?.lines.map((l) => nightTextPlain(l))
		).toEqual(['Night ends.', 'Wake everyone for the first day.']);
	});

	it("gives a character's step its text as lines, and a step with no text none", () => {
		const stagemanager = testGameCharacter('stagemanager');
		expect(
			stepNightText({ character: stagemanager, reminder: stagemanager.firstNightReminder }, 'first')
				?.lines.length
		).toBe(3);
		expect(stepNightText({ character: stagemanager })).toBeUndefined();
	});
});

// Trevor, 2026-11-08 (M75): a reminder row sits beneath the line that names its token;
// 2026-11-09: "if a token would be applied, it should showcase in that step".
describe('rowsOnLines', () => {
	const rows = (...labels: string[]) => labels.map((label) => ({ label }));
	const lines = (id: string, night: 'first' | 'other') => {
		const c = testGameCharacter(id);
		return stepNightText(
			{ character: c, reminder: night === 'first' ? c.firstNightReminder : c.otherNightReminder },
			night
		);
	};
	it("puts the Outlaw's Dead token on the line with the death marker", () => {
		const steps = lines('outlaw', 'other')!;
		const placed = rowsOnLines(steps, rows('Dead'));
		const at = Number(Object.keys(placed.onLine)[0]);
		expect(nightTextStepLines(steps)[at].some((s) => s.kind === 'dead')).toBe(true);
		expect(placed.rest).toEqual([]);
	});
	it('puts a token no line names on the first line, and a named one on its line', () => {
		const steps = lines('apothecary', 'other')!;
		expect(rowsOnLines(steps, rows('Poisoned', 'Other')).onLine[0]).toEqual(
			rows('Poisoned', 'Other')
		);
		const maths = rowsOnLines(lines('auditor', 'other'), rows('Abnormal'));
		expect(maths).toEqual({ onLine: { 0: rows('Abnormal') }, rest: [] });
	});
	it('keeps every row aside for a step with no text', () => {
		expect(rowsOnLines(undefined, rows('Dead'))).toEqual({ onLine: {}, rest: rows('Dead') });
	});
	it('places every token on a line of its step', () => {
		for (const id of [
			'outlaw',
			'plaguerider',
			'patientone',
			'twogundevil',
			'distiller',
			'badbatch',
			'doomsdaytrain'
		]) {
			const c = testGameCharacter(id);
			for (const night of ['first', 'other'] as const) {
				const steps = lines(id, night);
				if (!steps) continue;
				const placed = rowsOnLines(steps, rows(...c.reminders));
				expect(placed.rest, `${id} ${night}`).toEqual([]);
				expect(Object.values(placed.onLine).flat().length).toBe(c.reminders.length);
			}
		}
	});
});
