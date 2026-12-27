/**
 * Setup reminders. Each official character's tokens are the `setupPrep` key of its rules file
 * (linked to its wiki page); the behaviour tests below cite the pages they encode.
 */
import { describe, expect, it } from 'vitest';
import {
	newGame,
	run,
	testCharacters,
	testContext
} from '#lib/core/model/fixtures.test-support.ts';
import type { Command } from '#lib/core/engine/commands.ts';
import { dispatch, redo, undo, type GameSession } from '#lib/core/engine/log.ts';
import type { EngineContext } from '#lib/core/engine/context.ts';
import { testGameCharacters, testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { characterNames } from '#lib/core/rules/character-names.ts';
import {
	choiceOf,
	noteText,
	placeableSetupReminders,
	prepTextSegments,
	setupPrep,
	setupReminders,
	setupStepText,
	type SetupReminderOptions
} from './setup-reminders.ts';

const data = testGameData();

const PREP = [...testGameRules()].flatMap(([id, r]) =>
	r.setupPrep ? [{ id, ...r.setupPrep }] : []
);
const SETUP_REMINDER_ENTRIES = PREP.flatMap((p) =>
	p.reminders ? [{ id: p.id, reminders: p.reminders }] : []
);
const SETUP_NOTES = Object.fromEntries(PREP.flatMap((p) => (p.notes ? [[p.id, p.notes]] : [])));
const NO_SETUP_REMINDERS = Object.fromEntries(
	PREP.flatMap((p) => (p.none ? [[p.id, p.none]] : []))
);

/**
 * A game whose seats hold these characters, in order. A `impostor:pianoplayer` entry is the Drunk
 * shown the Piano Player; `+x` gives the seat that alignment.
 */
function grimoire(
	characters: string[],
	extra: Command[] = []
): { session: GameSession; ctx: EngineContext; seats: string[] } {
	const { session, ctx, seats } = newGame(characters.length);
	const commands: Command[] = characters.flatMap((spec, i): Command[] => {
		const [name, alignment] = spec.split('+');
		const [truly, shown] = name.split(':');
		const seatId = seats[i];
		const assign: Command = {
			type: 'AssignCharacter',
			seatId,
			characterId: shown ?? truly,
			...(alignment ? { alignment: alignment as 'good' | 'evil' } : {})
		};
		if (!shown) return [assign];
		const label = `Is The ${data.byId.get(truly)!.name}`;
		return [assign, { type: 'AddReminder', seatId, reminder: { characterId: truly, label } }];
	});
	return { session: run(session, ctx, ...commands, ...extra), ctx, seats };
}

function suggest(characters: string[], options?: SetupReminderOptions, extra: Command[] = []) {
	const { session, seats } = grimoire(characters, extra);
	return { list: setupReminders(session.game, testCharacters, options), seats, session };
}

/** "label → seat index" for a pre-filled suggestion, "label ?" when the Storyteller picks. */
function brief(characters: string[], options?: SetupReminderOptions, extra: Command[] = []) {
	const { list, seats } = suggest(characters, options, extra);
	return list.map(
		(s) =>
			`${s.characterId}: ${s.label} ${s.seatId === undefined ? '?' : `→ ${seats.indexOf(s.seatId)}`}`
	);
}

describe('coverage', () => {
	it('considers every official character with reminder tokens', () => {
		const curated = SETUP_REMINDER_ENTRIES.map((e) => e.id);
		const quiet = Object.keys(NO_SETUP_REMINDERS);
		expect(curated.filter((id) => quiet.includes(id))).toEqual([]);
		const all = new Set(PREP.map((p) => p.id));
		const withTokens = data.characters.filter(
			(c) => c.reminders.length + c.remindersGlobal.length > 0
		);
		expect(withTokens.filter((c) => !all.has(c.id)).map((c) => c.id)).toEqual([]);
		expect([...all].filter((id) => !data.byId.has(id))).toEqual([]);
	});

	it('uses only reminder tokens the character really has, no more than it has', () => {
		for (const entry of SETUP_REMINDER_ENTRIES) {
			const c = data.byId.get(entry.id)!;
			const tokens = [...c.reminders, ...c.remindersGlobal];
			for (const spec of entry.reminders) {
				const used = entry.reminders.filter((s) => s.label === spec.label).length;
				const owned = tokens.filter((t) => t === spec.label).length;
				expect(owned, `${entry.id}: ${spec.label}`).toBeGreaterThanOrEqual(used);
			}
		}
	});

	it('gives a reason and, for a choice, what to choose', () => {
		for (const entry of SETUP_REMINDER_ENTRIES) {
			for (const spec of entry.reminders) {
				expect(spec.reason, entry.id).toBeTruthy();
				if ('choose' in spec.target) expect(spec.target.choice, entry.id).toBeTruthy();
			}
		}
	});

	it('names its token in [brackets] in each step’s text', () => {
		for (const entry of SETUP_REMINDER_ENTRIES) {
			for (const spec of entry.reminders) {
				expect(spec.text, entry.id).toContain(`[${spec.label}]`);
			}
		}
	});

	it('keeps other preparation notes to real characters and their real tokens', () => {
		for (const [id, notes] of Object.entries(SETUP_NOTES)) {
			const c = data.byId.get(id);
			expect(c, id).toBeDefined();
			for (const note of notes) {
				for (const token of note.tokens ?? []) {
					expect([...c!.reminders, ...c!.remindersGlobal], id).toContain(token);
					expect(note.text, id).toContain(`[${token}]`);
				}
			}
		}
	});

	it('puts a token on the character’s own seat only for seated characters', () => {
		for (const entry of SETUP_REMINDER_ENTRIES) {
			const type = data.byId.get(entry.id)!.type;
			if (type === 'fabled' || type === 'loric') {
				expect(
					entry.reminders.every((s) => 'choose' in s.target),
					entry.id
				).toBe(true);
			}
		}
	});
});

describe('tokens on the character’s own seat', () => {
	// Drunk: the Drunk thinks they are a Townsfolk,
	// and the Storyteller marks the real Drunk with IS THE DRUNK.
	it('marks the Drunk, unless the token is already there', () => {
		expect(brief(['impostor', 'cardcounter', 'outlaw'])).toEqual(['impostor: Is The Impostor → 0']);
		expect(brief(['impostor:pianoplayer', 'cardcounter', 'outlaw'])).toEqual([]);
	});

	// Trevor, 2026-10-27: "Is The Impostor" is very important, so it comes first.
	it('lists the Drunk’s token before every other, wherever the Drunk sits', () => {
		const list = brief(['barkeep', 'cardcounter', 'impostor', 'outlaw']);
		expect(list[0]).toBe('impostor: Is The Impostor → 2');
		expect(list.slice(1).some((r) => r.startsWith('barkeep:'))).toBe(true);
	});

	// Patsy: the Patsy thinks they are good.
	it('marks the Patsy', () => {
		expect(brief(['cardcounter', 'patsy', 'outlaw'])).toEqual(['patsy: Is The Patsy → 1']);
		expect(brief(['cardcounter', 'patsy:pianoplayer', 'outlaw'])).toEqual([]);
	});

	// Bad Batch: night X is the number of Outsiders, and the
	// nights are counted from NIGHT 1.
	it('starts the Bad Batch’s night count, and marks night X when there is 1 Outsider', () => {
		expect(brief(['badbatch', 'cardcounter', 'outlaw'])).toEqual(['badbatch: Night 1 → 0']);
		expect(brief(['badbatch', 'folkhero', 'outlaw'])).toEqual([
			'badbatch: Night 1 → 0',
			'badbatch: X → 0'
		]);
		expect(brief(['badbatch', 'folkhero', 'loner', 'outlaw'])).toEqual(['badbatch: Night 1 → 0']);
	});

	// Stampede and
	// Doomsday Train: the day count starts on the first day.
	it('puts DAY 1 on the Stampede and the Doomsday Train for the first day', () => {
		expect(brief(['stampede', 'cardcounter'])).toEqual(['stampede: Day 1 → 0']);
		expect(brief(['cardcounter', 'doomsdaytrain'])).toEqual(['doomsdaytrain: Day 1 → 1']);
		expect(brief(['stampede', 'cardcounter'], { timings: ['setup'] })).toEqual([]);
		expect(brief(['stampede', 'impostor'], { timings: ['first-day'] })).toEqual([
			'stampede: Day 1 → 0'
		]);
	});
});

describe('tokens on a player the Storyteller picks', () => {
	// Barkeep: TOWNSFOLK by a Townsfolk, WRONG by
	// any player but that one (the Barkeep herself too, Trevor 2026-10-18).
	it('pre-fills the Barkeep’s Townsfolk when only one player fits', () => {
		const { list, seats } = suggest(['barkeep', 'cardcounter', 'folkhero', 'outlaw']);
		expect(list.map((s) => [s.label, s.seatId, s.choice])).toEqual([
			['Citizen', seats[1], undefined],
			['Wrong', undefined, 'any player']
		]);
		// Wrong is any player but the Townsfolk player.
		expect(list[1].candidates).toEqual([seats[0], seats[2], seats[3]]);
	});

	it('leaves the Barkeep’s Townsfolk to the Storyteller when several fit', () => {
		const { list, seats } = suggest(['barkeep', 'cardcounter', 'pianoplayer', 'outlaw']);
		expect(list[0]).toMatchObject({
			label: 'Citizen',
			choice: 'a Citizen player',
			candidates: [seats[1], seats[2]]
		});
		expect(list[0].seatId).toBeUndefined();
	});

	// Barkeep and
	// Drunk: the Drunk is not a Townsfolk, and a Drunk
	// who thinks they are the Barkeep still gets information.
	it('reads true characters: a Drunk is not a Townsfolk and still gets Barkeep tokens', () => {
		expect(brief(['impostor:barkeep', 'impostor:cardcounter', 'pianoplayer', 'outlaw'])).toEqual([
			'barkeep: Citizen → 2',
			'barkeep: Wrong ?'
		]);
	});

	// Plague Rider: while preparing the first night, the
	// nearest Townsfolk each way (skipping other types) are poisoned.
	it('poisons the Plague Rider’s nearest Townsfolk each way', () => {
		expect(
			brief(['plaguerider', 'folkhero', 'cardcounter', 'pianoplayer', 'railroadtycoon', 'deputy'])
		).toEqual(['plaguerider: Poisoned → 5', 'plaguerider: Poisoned → 2']);
		// One Townsfolk nearest both ways gets one token; the other is left to the Storyteller.
		expect(brief(['plaguerider', 'cardcounter', 'folkhero'])).toEqual([
			'plaguerider: Poisoned → 1',
			'plaguerider: Poisoned ?'
		]);
	});

	// A placed Poisoned covers the suggestion for its own side, in either order.
	it('a placed Plague Rider Poisoned leaves the other side’s suggestion', () => {
		const cast = [
			'plaguerider',
			'folkhero',
			'cardcounter',
			'pianoplayer',
			'railroadtycoon',
			'deputy'
		];
		const poison =
			(i: number) =>
			(s: string[]): Command => ({
				type: 'AddReminder',
				seatId: s[i],
				reminder: { characterId: 'plaguerider', label: 'Poisoned' }
			});
		const after = (i: number) => {
			const { seats } = grimoire(cast);
			return brief(cast, undefined, [poison(i)(seats)]);
		};
		// Clockwise (the Card Counter, seat 2) first: the anticlockwise Deputy is left.
		expect(after(2)).toEqual(['plaguerider: Poisoned → 5']);
		// Anticlockwise (the Deputy, seat 5) first: the clockwise Card Counter is left.
		expect(after(5)).toEqual(['plaguerider: Poisoned → 2']);
	});

	// Bookkeeper: with no Outsiders in play the
	// Bookkeeper learns 0, so there are no tokens; the Drunk is an Outsider.
	it('gives the Bookkeeper tokens only when an Outsider is in play', () => {
		expect(brief(['bookkeeper', 'cardcounter', 'outlaw'])).toEqual([]);
		expect(brief(['bookkeeper', 'impostor:cardcounter', 'pianoplayer', 'outlaw'])).toEqual([
			'bookkeeper: Outcast → 1',
			'bookkeeper: Wrong ?'
		]);
	});

	// Private Eye
	it('pre-fills the Private Eye’s Minion when there is one Minion', () => {
		expect(brief(['privateeye', 'apothecary', 'cardcounter', 'outlaw'])).toEqual([
			'privateeye: Henchman → 1',
			'privateeye: Wrong ?'
		]);
	});

	// Card Reader: any good player, even the
	// Card Reader.
	it('offers every good player, the Card Reader too, as the red herring', () => {
		const { list, seats } = suggest(['cardreader', 'cardcounter', 'apothecary', 'outlaw']);
		expect(list).toEqual([
			expect.objectContaining({
				characterId: 'cardreader',
				label: 'Red Herring',
				choice: 'any good player, even the Card Reader',
				candidates: [seats[0], seats[1]],
				timing: 'setup'
			})
		]);
	});

	it('does not suggest a token already in the grimoire', () => {
		const { seats } = grimoire(['cardreader', 'cardcounter', 'outlaw']);
		const placed: Command = {
			type: 'AddReminder',
			seatId: seats[1],
			reminder: { characterId: 'cardreader', label: 'Red Herring' }
		};
		expect(brief(['cardreader', 'cardcounter', 'outlaw'], undefined, [placed])).toEqual([]);
	});

	// Godparent: the grandchild is a good player.
	it('pre-fills the Grandchild when one other good player is in play', () => {
		expect(brief(['godparent', 'cardcounter', 'apothecary', 'outlaw'])).toEqual([
			'godparent: Grandchild → 1'
		]);
	});

	// Rival: the good twin is a good player.
	it('offers the good players as the Rival’s twin', () => {
		const { list, seats } = suggest(['rival', 'cardcounter', 'pianoplayer', 'outlaw']);
		expect(list).toEqual([
			expect.objectContaining({ label: 'Twin', candidates: [seats[1], seats[2]] })
		]);
		expect(brief(['rival', 'cardcounter', 'outlaw'])).toEqual(['rival: Twin → 1']);
	});

	// Tumbleweed: with extra Village Idiots, one is
	// drunk.
	it('marks one of several Village Idiots as drunk', () => {
		expect(brief(['tumbleweed', 'cardcounter', 'outlaw'])).toEqual([]);
		const { list, seats } = suggest(['tumbleweed', 'cardcounter', 'tumbleweed', 'outlaw']);
		expect(list).toEqual([
			expect.objectContaining({ label: 'Drunk', candidates: [seats[0], seats[2]] })
		]);
	});

	// Pathfinder: KNOW on an evil player.
	it('points the Pathfinder at an evil player', () => {
		expect(brief(['pathfinder', 'cardcounter', 'outlaw'])).toEqual(['pathfinder: Know → 2']);
		expect(brief(['pathfinder', 'apothecary', 'outlaw'])).toEqual(['pathfinder: Know ?']);
	});

	// Old Friend,
	// Clear Conscience and
	// Hotelier
	it('gives the Old Friend, Clear Conscience and Hotelier their KNOW tokens', () => {
		expect(brief(['oldfriend', 'cardcounter', 'outlaw'])).toEqual(['oldfriend: Know → 1']);
		// Two different players who aren't the Demon.
		expect(brief(['clearconscience', 'cardcounter', 'apothecary', 'outlaw'])).toEqual([
			'clearconscience: Know ?',
			'clearconscience: Know ?'
		]);
		const { list, seats } = suggest(['clearconscience', 'cardcounter', 'outlaw']);
		expect(list.map((s) => s.seatId)).toEqual([seats[1], undefined]);
		expect(list[1].candidates).toEqual([]);
		// 1 evil and 2 good.
		expect(brief(['hotelier', 'cardcounter', 'pianoplayer', 'outlaw'])).toEqual([
			'hotelier: Know → 3',
			'hotelier: Know ?',
			'hotelier: Know ?'
		]);
	});

	// Loyal Hound: AMIGO on a player of the Loyal Hound's alignment.
	it('offers the Loyal Hound’s Amigo among players of the Loyal Hound’s alignment', () => {
		expect(brief(['loyalhound+evil', 'cardcounter', 'outlaw'])).toEqual(['loyalhound: Amigo → 2']);
	});

	// Sworn Partners: a Fabled, so not on a seat; the
	// Storyteller marks the two Revolutionaries.
	it('covers Fabled and Loric in play', () => {
		const { list } = suggest(['cardcounter', 'outlaw'], undefined, [
			{ type: 'AddRuleCharacter', characterId: 'swornpartners' }
		]);
		expect(list).toEqual([
			expect.objectContaining({ characterId: 'swornpartners', label: 'Register Falsely?' })
		]);
	});

	// Pretender and
	// Riverboat Captain: no tokens before the first night.
	it('suggests nothing for characters that need no setup tokens', () => {
		expect(
			brief(['pretender', 'riverboatcaptain', 'ponyexpressrider', 'runawayheiress', 'outlaw'])
		).toEqual([]);
		expect(NO_SETUP_REMINDERS.pretender).toBeDefined();
	});
});

describe('custom characters', () => {
	// A homebrew Townsfolk told about a Minion at setup, as the Private Eye is
	// (Private Eye).
	it('get setup tokens and prep notes from their rules block', () => {
		const issues = new Issues();
		const scout = parseCharacter(
			{
				id: 'scout',
				name: 'Scout',
				team: 'townsfolk',
				ability: 'You start knowing a Minion.',
				reminders: ['Spotted'],
				rules: {
					setupPrep: {
						reminders: [
							{
								label: 'Spotted',
								text: 'Choose a Minion: put [Spotted] on them',
								target: { choose: 'minion', choice: 'a Minion player' },
								reason: 'Marks the Minion the Scout learns about'
							}
						],
						notes: [{ text: 'Choose a fake Minion to show alongside' }]
					}
				}
			},
			'[0]',
			issues,
			{ scriptFields: true }
		);
		expect(issues.list).toEqual([]);
		const all = new Map([...testCharacters, [scout!.id, scout!]]);
		const { session, ctx, seats } = newGame(3, { ctx: testContext({ characters: all }) });
		const game = run(
			session,
			ctx,
			...['scout', 'apothecary', 'outlaw'].map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			}))
		).game;
		expect(setupReminders(game, all)).toMatchObject([
			{ characterId: 'scout', label: 'Spotted', seatId: seats[1] }
		]);
		expect(setupPrep('scout', 'Scout', all).map((s) => s.text)).toEqual([
			'Choose a Minion: put [Spotted] on them',
			'Choose a fake Minion to show alongside'
		]);
	});
});

describe('setupPrep', () => {
	// Drunk and Clear Conscience
	it('lists each character’s preparation, one step per text', () => {
		expect(setupPrep('impostor', 'Impostor', testGameCharacters())).toEqual([
			{
				text: 'Put [Is The Impostor] on the Impostor; choose a not-in-play Citizen they think they are',
				tokens: ['Is The Impostor'],
				target: 'the Impostor'
			}
		]);
		expect(setupPrep('clearconscience', 'Clear Conscience', testGameCharacters())).toEqual([
			{
				text: 'Choose 2 players who aren’t the Beast: put [Know] on each',
				tokens: ['Know', 'Know'],
				target: 'a player who isn’t the Beast'
			}
		]);
		// Hotelier: 1 evil and 2 good, so no single target.
		expect(setupPrep('hotelier', 'Hotelier', testGameCharacters())).toEqual([
			{
				text: 'Choose 3 players for the Hotelier, exactly 1 evil: put [Know] on each',
				tokens: ['Know', 'Know', 'Know']
			}
		]);
		// Tempter: a secret word, no token.
		expect(setupPrep('tempter', 'Tempter', testGameCharacters())).toEqual([
			{ text: 'Choose the Tempter’s secret word', tokens: [] }
		]);
		expect(setupPrep('cardcounter', 'Card Counter', testGameCharacters())).toEqual([]);
	});

	// Godparent, /Village_Idiot (Trevor’s review)
	it('uses the reviewed wording for the Godparent and Tumbleweed', () => {
		expect(setupPrep('godparent', 'Godparent', testGameCharacters())[0].text).toBe(
			'Choose a good player: put [Grandchild] on them'
		);
		expect(setupPrep('tumbleweed', 'Tumbleweed', testGameCharacters())[0].text).toBe(
			'If multiple Tumbleweeds, mark one as [Drunk] on them'
		);
	});

	// Whispering Canyon: the Storyteller picks the phrase.
	it('asks for a value where the Storyteller chooses one', () => {
		expect(setupPrep('whisperingcanyon', 'Whispering Canyon', testGameCharacters())).toEqual([
			{
				text: 'Choose the Whispering Canyon’s secret phrase',
				tokens: [],
				value: { key: 'phrase', label: 'Secret phrase' }
			}
		]);
	});
});

describe('prepTextSegments', () => {
	it('draws [Token] as a reminder and character names as badges', () => {
		const names = characterNames(data.characters);
		expect(
			prepTextSegments('If multiple Village Idiots, put [Drunk] on the Card Reader', names)
		).toEqual([
			{ kind: 'text', text: 'If multiple Village Idiots, put ' },
			{ kind: 'reminder', label: 'Drunk' },
			{ kind: 'text', text: ' on the ' },
			{ kind: 'character', id: 'cardreader' }
		]);
	});
});

describe('ApplySetupReminders', () => {
	it('places the pre-filled suggestions as normal reminders, undone in one step', () => {
		const { session, ctx, seats } = grimoire([
			'impostor',
			'barkeep',
			'cardcounter',
			'folkhero',
			'outlaw'
		]);
		const placements = placeableSetupReminders(setupReminders(session.game, testCharacters));
		expect(placements).toEqual([
			{ seatId: seats[0], reminder: { characterId: 'impostor', label: 'Is The Impostor' } },
			{ seatId: seats[2], reminder: { characterId: 'barkeep', label: 'Citizen' } }
		]);
		const applied = dispatch(session, { type: 'ApplySetupReminders', placements }, ctx);
		if (!applied.ok) throw new Error(applied.error.message);
		expect(applied.warnings).toEqual([]);
		const { game } = applied.session;
		expect(game.seats[seats[0]].reminders).toMatchObject([{ label: 'Is The Impostor' }]);
		expect(game.seats[seats[2]].reminders).toMatchObject([{ label: 'Citizen' }]);
		// Placed, so no longer suggested.
		expect(placeableSetupReminders(setupReminders(game, testCharacters))).toEqual([]);

		const back = undo(applied.session);
		expect(back.game).toEqual(session.game);
		expect(redo(back).game).toEqual(game);

		// The Storyteller can move or remove each one.
		const townsfolk = game.seats[seats[2]].reminders[0].reminderId;
		const moved = run(applied.session, ctx, {
			type: 'MoveReminder',
			reminderId: townsfolk,
			toSeatId: seats[1]
		});
		expect(moved.game.seats[seats[1]].reminders.map((r) => r.label)).toEqual(['Citizen']);
		const removed = run(moved, ctx, { type: 'RemoveReminder', reminderId: townsfolk });
		expect(removed.game.seats[seats[1]].reminders).toEqual([]);
	});

	it('refuses an unknown seat and warns when there is nothing to place', () => {
		const { session, ctx } = grimoire(['cardcounter', 'outlaw']);
		const bad = dispatch(
			session,
			{
				type: 'ApplySetupReminders',
				placements: [{ seatId: 'nobody', reminder: { characterId: 'cardcounter', label: 'x' } }]
			},
			ctx
		);
		expect(bad.ok ? 'accepted' : bad.error.code).toBe('unknown-seat');
		const empty = dispatch(session, { type: 'ApplySetupReminders', placements: [] }, ctx);
		expect(empty.ok && empty.warnings.map((w) => w.code)).toEqual(['no-change']);
	});

	it('warns, like AddReminder, about a token the character does not have', () => {
		const { session, ctx, seats } = grimoire(['cardcounter', 'outlaw']);
		const result = dispatch(
			session,
			{
				type: 'ApplySetupReminders',
				placements: [
					{ seatId: seats[0], reminder: { characterId: 'outlaw', label: 'Red Herring' } }
				]
			},
			ctx
		);
		expect(result.ok && result.warnings.map((w) => w.code)).toEqual(['reminder-not-for-character']);
	});
});

describe('a custom character’s setup steps, made from its parts (M84)', () => {
	it('says to put the token on who may get it, or on its own player', () => {
		expect(
			setupStepText({ label: 'Lit', target: { choose: 'good' } } as Parameters<
				typeof setupStepText
			>[0])
		).toBe('Put [Lit] on a good player');
		expect(
			setupStepText({ label: 'Lit', target: { self: true } } as Parameters<typeof setupStepText>[0])
		).toBe('Put [Lit] on its own player');
		expect(choiceOf({ choose: 'not-demon' })).toBe('Anyone but a Beast');
	});

	it('keeps an official character’s own words', () => {
		const spec = testGameRules().get('barkeep')!.setupPrep!.reminders![0]!;
		expect(setupStepText(spec)).toBe(spec.text);
	});

	it('says what a note asks for, or the reminders it uses', () => {
		expect(noteText({ value: { key: 'phrase', label: 'Secret phrase' } })).toBe(
			'Note down: Secret phrase'
		);
		expect(noteText({ tokens: ['Goal'] })).toBe('Prepare [Goal]');
	});
});
