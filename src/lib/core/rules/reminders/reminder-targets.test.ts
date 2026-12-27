/**
 * Reminder targets: the `reminderTargets` part of each character's rules file
 * (`data/rules/<id>.json`), read from the character's wiki page; the behaviour tests below
 * cite the pages they encode.
 */
import { describe, expect, it } from 'vitest';
import { newGame, plainGame, run, testCharacters } from '#lib/core/model/fixtures.test-support.ts';
import type { Command } from '#lib/core/engine/commands.ts';
import type { GameSession } from '#lib/core/engine/log.ts';
import { pickHistory } from '#lib/core/engine/pick-history.ts';
import type { EngineContext } from '#lib/core/engine/context.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import type { Reminder } from '#lib/core/model/types.ts';
import {
	reminderOffered,
	reminderTargetMisses,
	reminderTargets,
	targetRule
} from './reminder-targets.ts';
import { REMINDER_TARGETS } from './reminder-targets.test-support.ts';

const data = testGameData();

/**
 * A game whose seats hold these characters, in order. `impostor:pianoplayer` is the Drunk shown the
 * Piano Player; `+evil` sets the seat's alignment; `!` marks the player dead.
 */
function grimoire(
	specs: string[],
	extra: Command[] = []
): { session: GameSession; seats: string[]; ctx: EngineContext } {
	const { session, ctx, seats } = newGame(specs.length);
	const commands = specs.flatMap((spec, i): Command[] => {
		const dead = spec.endsWith('!');
		const [name, alignment] = spec.replace(/!$/, '').split('+');
		const [truly, shown] = name.split(':');
		const seatId = seats[i];
		const out: Command[] = [
			{
				type: 'AssignCharacter',
				seatId,
				characterId: shown ?? truly,
				...(alignment ? { alignment: alignment as 'good' | 'evil' } : {})
			}
		];
		if (shown) {
			const label = `Is The ${data.byId.get(truly)!.name}`;
			out.push({ type: 'AddReminder', seatId, reminder: { characterId: truly, label } });
		}
		if (dead) out.push({ type: 'SetDead', seatId, dead: true });
		return out;
	});
	return { session: run(session, ctx, ...commands, ...extra), seats, ctx };
}

const characters = newGame(1).ctx.characters;

/** Indexes of the seats a token fits, in seating order. */
function fitting(session: GameSession, reminder: Reminder): number[] {
	return reminderTargets(session.game, reminder, characters).flatMap((fit, i) =>
		fit.misses.length === 0 ? [i] : []
	);
}

describe('every official reminder token has a target rule', () => {
	const withReminders = data.characters.filter(
		(c) => c.reminders.length > 0 || c.remindersGlobal.length > 0
	);

	it.each(withReminders.map((c) => [c.id, c] as const))('%s', (_, character) => {
		const entry = REMINDER_TARGETS[character.id];
		expect(entry, `${character.id} has no target rules`).toBeDefined();
		const labels = new Set([...character.reminders, ...character.remindersGlobal]);
		expect(new Set(Object.keys(entry.labels))).toEqual(labels);
		for (const [label, rule] of Object.entries(entry.labels)) {
			expect(rule.note?.length, `${character.id} ${label}`).toBeGreaterThan(0);
			expect(rule.global === true || rule.seat !== undefined, `${character.id} ${label}`).toBe(
				true
			);
			for (const other of [rule.withLabel, rule.notWithLabel, rule.neighbour?.of]) {
				if (other !== undefined && other !== 'self') expect(labels).toContain(other);
			}
		}
	});

	it('lists no character without reminder tokens', () => {
		const ids = new Set(withReminders.map((c) => c.id));
		expect(Object.keys(REMINDER_TARGETS).filter((id) => !ids.has(id))).toEqual([]);
	});
});

describe('reminder targets', () => {
	// Bone Rancher: a killed Minion keeps its ability and
	// poisons a nearby Townsfolk, counting only Townsfolk either way round.
	it('Bone Rancher: Has Ability only on a killed Minion, Poisoned on its nearest Townsfolk', () => {
		const { session, seats, ctx } = grimoire([
			'bonerancher',
			'cardcounter',
			'hiredhand',
			'apothecary',
			'loner',
			'pianoplayer',
			'deputy'
		]);
		const dead: Command[] = [
			{
				type: 'AddReminder',
				seatId: seats[3],
				reminder: { characterId: 'bonerancher', label: 'Dead' }
			},
			{
				type: 'AddReminder',
				seatId: seats[3],
				reminder: { characterId: 'bonerancher', label: 'Has Ability' }
			}
		];
		const s = run(session, ctx, ...dead);
		expect(fitting(session, { characterId: 'bonerancher', label: 'Has Ability' })).toEqual([]);
		expect(fitting(s, { characterId: 'bonerancher', label: 'Has Ability' })).toEqual([3]);
		// The Card Counter (seat 1) is the nearest Townsfolk anticlockwise, skipping the Hired Hand; the
		// Piano Player (seat 5) clockwise, skipping the Loner.
		expect(fitting(s, { characterId: 'bonerancher', label: 'Poisoned' })).toEqual([1, 5]);
		expect(
			reminderTargetMisses(
				s.game,
				{ characterId: 'bonerancher', label: 'Poisoned' },
				seats[2],
				characters
			)
		).toEqual(['type', 'neighbour']);
	});

	// Plague Rider: its two nearest Townsfolk are poisoned.
	it('Plague Rider: its nearest Townsfolk each way', () => {
		const { session } = grimoire([
			'plaguerider',
			'folkhero',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'loner'
		]);
		expect(fitting(session, { characterId: 'plaguerider', label: 'Poisoned' })).toEqual([2, 4]);
	});

	// Schoolteacher: her alive neighbours, while both are good.
	it('Schoolteacher: only her living good neighbours', () => {
		const { session } = grimoire([
			'cardcounter',
			'deputy!',
			'schoolteacher',
			'pianoplayer',
			'outlaw'
		]);
		expect(fitting(session, { characterId: 'schoolteacher', label: 'Cannot Die' })).toEqual([0, 3]);
	});

	// Barkeep: one Townsfolk and one other player, who may
	// be the Barkeep herself (Trevor, 2026-10-18).
	// The Barkeep may be shown herself (Trevor, 2026-10-23).
	it('Barkeep: Townsfolk on any Townsfolk, herself too; Wrong anywhere but that player', () => {
		const { session, seats, ctx } = grimoire(['barkeep', 'cardcounter', 'hiredhand', 'outlaw'], []);
		expect(fitting(session, { characterId: 'barkeep', label: 'Citizen' })).toEqual([0, 1]);
		const s = run(session, ctx, {
			type: 'AddReminder',
			seatId: seats[1],
			reminder: { characterId: 'barkeep', label: 'Citizen' }
		});
		expect(fitting(s, { characterId: 'barkeep', label: 'Wrong' })).toEqual([0, 2, 3]);
	});

	// Private Eye: two players are shown, one of them a
	// Minion; the other may be the Private Eye (Trevor, 2026-10-18).
	it('Private Eye: Minion on another Minion; Wrong anywhere but that player', () => {
		const { session, seats, ctx } = grimoire(
			['privateeye', 'cardcounter', 'apothecary', 'outlaw'],
			[]
		);
		expect(fitting(session, { characterId: 'privateeye', label: 'Henchman' })).toEqual([2]);
		const s = run(session, ctx, {
			type: 'AddReminder',
			seatId: seats[2],
			reminder: { characterId: 'privateeye', label: 'Henchman' }
		});
		expect(fitting(s, { characterId: 'privateeye', label: 'Wrong' })).toEqual([0, 1, 3]);
	});

	// Bookkeeper: two players are shown, one of them an
	// Outsider; neither is the Bookkeeper.
	it('Bookkeeper: Outsider on another Outsider; Wrong anywhere but that player', () => {
		const { session, seats, ctx } = grimoire(
			['bookkeeper', 'cardcounter', 'hiredhand', 'outlaw'],
			[]
		);
		expect(fitting(session, { characterId: 'bookkeeper', label: 'Outcast' })).toEqual([2]);
		const s = run(session, ctx, {
			type: 'AddReminder',
			seatId: seats[2],
			reminder: { characterId: 'bookkeeper', label: 'Outcast' }
		});
		expect(fitting(s, { characterId: 'bookkeeper', label: 'Wrong' })).toEqual([0, 1, 3]);
	});

	// Drunk: the Drunk is dealt a Townsfolk token, so
	// "Is The Impostor" is never on a Minion, Demon or Outsider (Trevor, 2026-10-18).
	it('Drunk: Is The Impostor only beside a Townsfolk token', () => {
		const { session } = grimoire([
			'cardcounter',
			'hiredhand',
			'apothecary',
			'outlaw',
			'pianoplayer'
		]);
		expect(fitting(session, { characterId: 'impostor', label: 'Is The Impostor' })).toEqual([0, 4]);
	});

	// Drunk and Apothecary:
	// a drunk or poisoned player's information can be false, so their info tokens fit any seat
	// (Trevor, 2026-10-18: "like a librarian being drunk, they can see anyone").
	it('Bookkeeper really the Drunk: Outsider and Wrong fit any seat', () => {
		const { session } = grimoire(['impostor:bookkeeper', 'cardcounter', 'hiredhand', 'outlaw']);
		expect(fitting(session, { characterId: 'bookkeeper', label: 'Outcast' })).toEqual([0, 1, 2, 3]);
		expect(fitting(session, { characterId: 'bookkeeper', label: 'Wrong' })).toEqual([0, 1, 2, 3]);
	});

	it('poisoned Barkeep and Private Eye: their tokens fit any seat', () => {
		const { session, seats, ctx } = grimoire([
			'barkeep',
			'privateeye',
			'cardcounter',
			'apothecary'
		]);
		const poisoned = (seatId: string): Command => ({
			type: 'AddReminder',
			seatId,
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		});
		expect(fitting(session, { characterId: 'barkeep', label: 'Citizen' })).toEqual([0, 1, 2]);
		const s = run(session, ctx, poisoned(seats[0]), poisoned(seats[1]));
		expect(fitting(s, { characterId: 'barkeep', label: 'Citizen' })).toEqual([0, 1, 2, 3]);
		expect(fitting(s, { characterId: 'privateeye', label: 'Henchman' })).toEqual([0, 1, 2, 3]);
	});

	// Loner and Peeping Tom:
	// they may register as the other side, so info tokens fit them (Trevor, 2026-10-18).
	it('Loner and Peeping Tom fit the info tokens they may register for', () => {
		const { session } = grimoire(['privateeye', 'barkeep', 'loner', 'peepingtom', 'outlaw']);
		expect(fitting(session, { characterId: 'privateeye', label: 'Henchman' })).toEqual([2, 3]);
		expect(fitting(session, { characterId: 'barkeep', label: 'Citizen' })).toEqual([0, 1, 3]);
	});

	// Temperance Speaker: the chosen player loses their ability if
	// they are a Minion. Loner: an ability that affects
	// only Minions may work on a Loner; a drunk Loner has no ability, so registers truly.
	it('Temperance Speaker: No Ability fits Minions, and a Loner unless the Loner is drunk', () => {
		const { session, seats, ctx } = grimoire([
			'temperancespeaker',
			'cardcounter',
			'loner',
			'peepingtom',
			'outlaw'
		]);
		const preached = { characterId: 'temperancespeaker', label: 'No Ability' };
		expect(fitting(session, preached)).toEqual([2, 3]);
		const s = run(session, ctx, {
			type: 'AddReminder',
			seatId: seats[2],
			reminder: { characterId: 'heartbreaker', label: 'Drunk' }
		});
		expect(fitting(s, preached)).toEqual([3]);
	});

	// Duellist: the chosen player dies if good.
	// Peeping Tom: an ability that affects only good players may
	// work on the Peeping Tom.
	it('Duellist: Dead fits good players and a Peeping Tom', () => {
		const { session } = grimoire(['duellist', 'cardcounter', 'peepingtom', 'outlaw']);
		expect(fitting(session, { characterId: 'duellist', label: 'Dead' })).toEqual([1, 2]);
	});

	// Clear Conscience: a sober Clear Conscience's Know tokens are never on
	// the Demon; a drunk one's may be.
	it('Clear Conscience: Know never on the Demon unless the Clear Conscience is drunk', () => {
		const { session, seats, ctx } = grimoire(['clearconscience', 'cardcounter', 'outlaw']);
		expect(fitting(session, { characterId: 'clearconscience', label: 'Know' })).not.toContain(2);
		const s = run(session, ctx, {
			type: 'AddReminder',
			seatId: seats[0],
			reminder: { characterId: 'heartbreaker', label: 'Drunk' }
		});
		expect(fitting(s, { characterId: 'clearconscience', label: 'Know' })).toContain(2);
	});

	// Rival: the twin is of the opposite alignment.
	it('Rival: the twin is the opposite alignment and never the Rival', () => {
		const { session } = grimoire(['rival', 'cardcounter', 'outlaw', 'pianoplayer']);
		expect(fitting(session, { characterId: 'rival', label: 'Twin' })).toEqual([1, 3]);
	});

	// Patsy: sits next to the Demon, and is evil.
	// Placing it makes a good player the Patsy, and evil: it fits the nearest good player
	// each side of the Demon, passing over evil players (Trevor, 2026-10-23).
	it('Patsy: the nearest good player each side of the Demon', () => {
		const { session } = grimoire(['cardcounter', 'pianoplayer', 'outlaw', 'righthand', 'deputy']);
		expect(fitting(session, { characterId: 'patsy', label: 'Is The Patsy' })).toEqual([1, 4]);
	});

	// Loner: a Loner may register as the Demon, so the
	// good players beside it fit too (Trevor, 2026-10-23).
	it('Patsy: beside a Loner who may register as the Demon', () => {
		const { session } = grimoire([
			'cardcounter',
			'loner',
			'deputy',
			'sheriff',
			'outlaw',
			'folkhero'
		]);
		expect(fitting(session, { characterId: 'patsy', label: 'Is The Patsy' })).toEqual([0, 2, 3, 5]);
	});

	// Coroner: the token marks the dead executee.
	it('Coroner: Died Today only on a dead player', () => {
		const { session } = grimoire(['coroner', 'pianoplayer!', 'outlaw']);
		expect(fitting(session, { characterId: 'coroner', label: 'Died Today' })).toEqual([1]);
	});

	// Stampede: the day tokens go on the Stampede itself, as every
	// token with nowhere else to go does (Trevor, 2026-10-23).
	it('Stampede: day tokens go on the Stampede', () => {
		const { session, seats } = grimoire(['stampede', 'cardcounter']);
		expect(fitting(session, { characterId: 'stampede', label: 'Day 1' })).toEqual([0]);
		expect(
			reminderTargetMisses(
				session.game,
				{ characterId: 'stampede', label: 'Day 1' },
				seats[1],
				characters
			)
		).toEqual(['not-self']);
	});

	// A Fabled's own tokens still mark the game: a Fabled has no seat.
	it('Fabled tokens still mark the game', () => {
		const { session, seats } = grimoire(['cardcounter']);
		expect(
			reminderTargetMisses(
				session.game,
				{ characterId: 'honestmistake', label: 'Whoopsie' },
				seats[0],
				characters
			)
		).toEqual(['global']);
	});

	// Gunfighter: "No Ability" marks the Gunfighter itself.
	it('a token for the character itself fits only its own seat, wherever it sits', () => {
		const { session } = grimoire(['cardcounter', 'gunfighter', 'outlaw']);
		expect(fitting(session, { characterId: 'gunfighter', label: 'No Ability' })).toEqual([1]);
	});

	it('judges nothing it cannot: homebrew tokens, and owner rules with the owner out of play', () => {
		const { session } = grimoire(['cardcounter', 'outlaw']);
		expect(fitting(session, { characterId: 'homebrew', label: 'Anything' })).toEqual([0, 1]);
		expect(
			targetRule(plainGame(), { characterId: 'cardcounter', label: 'Nope' }, testCharacters)
		).toBeUndefined();
		expect(fitting(session, { characterId: 'gunfighter', label: 'No Ability' })).toEqual([0, 1]);
	});
});

// Trevor's corrections, 2026-10-23: one test per line of his list.
describe('placement corrections (Trevor, 2026-10-23)', () => {
	const know = (characterId: string, seatId: string): Command => ({
		type: 'AddReminder',
		seatId,
		reminder: { characterId, label: 'Know' }
	});

	// Hotelier: three players, exactly one of them evil.
	it('Hotelier: Know fits two good players and one evil player', () => {
		const { session, seats, ctx } = grimoire([
			'hotelier',
			'cardcounter',
			'deputy',
			'outlaw',
			'apothecary'
		]);
		const two = run(session, ctx, know('hotelier', seats[1]), know('hotelier', seats[2]));
		expect(fitting(two, { characterId: 'hotelier', label: 'Know' })).toEqual([3, 4]);
		const three = run(two, ctx, know('hotelier', seats[3]));
		expect(fitting(three, { characterId: 'hotelier', label: 'Know' })).toEqual([]);
	});

	// Old Friend: the good player may be the Old Friend.
	it('Old Friend: may learn themself', () => {
		const { session } = grimoire(['oldfriend', 'cardcounter', 'outlaw']);
		expect(fitting(session, { characterId: 'oldfriend', label: 'Know' })).toEqual([0, 1]);
	});

	// Pathfinder: an evil Pathfinder may be the evil
	// player it knows.
	it('Pathfinder: may learn themself', () => {
		const { session } = grimoire(['pathfinder+evil', 'outlaw', 'cardcounter']);
		expect(fitting(session, { characterId: 'pathfinder', label: 'Know' })).toEqual([0, 1]);
	});

	// Private Eye: no self rule; the Private Eye is no
	// Minion, so it never fits anyway.
	it('Private Eye: Minion fits only Minions, with no rule about self', () => {
		const { session } = grimoire(['privateeye', 'apothecary', 'outlaw']);
		expect(
			targetRule(plainGame(), { characterId: 'privateeye', label: 'Henchman' }, testCharacters)
				?.seat
		).toBe('any');
		expect(fitting(session, { characterId: 'privateeye', label: 'Henchman' })).toEqual([1]);
	});

	// Godparent: any good player, of any type, since a
	// Minion or Demon may be good.
	it('Godparent: Grandchild fits a good Minion', () => {
		const { session } = grimoire(['godparent', 'apothecary+good', 'outlaw']);
		expect(fitting(session, { characterId: 'godparent', label: 'Grandchild' })).toEqual([1]);
	});

	// Tumbleweed: the extra drunk one needs two or more.
	it('Tumbleweed: Drunk is offered only with 2 or more Village Idiots', () => {
		const drunk = { characterId: 'tumbleweed', label: 'Drunk' };
		const one = grimoire(['tumbleweed', 'cardcounter', 'outlaw']);
		expect(reminderOffered(one.session.game, drunk, characters)).toBe(false);
		const two = grimoire(['tumbleweed', 'tumbleweed', 'outlaw']);
		expect(reminderOffered(two.session.game, drunk, characters)).toBe(true);
		expect(
			reminderOffered(one.session.game, { characterId: 'cardcounter', label: 'x' }, characters)
		).toBe(true);
	});

	// Coroner: an executed Coroner died today too,
	// which the Buzzard may need.
	it('Coroner: Died Today fits the Coroner', () => {
		const { session } = grimoire(['coroner!', 'cardcounter']);
		expect(fitting(session, { characterId: 'coroner', label: 'Died Today' })).toEqual([0]);
	});

	// Doctor: a dead Doctor cannot act.
	it('Doctor: Alive never fits the Doctor', () => {
		const { session } = grimoire(['owndoctor!', 'pianoplayer!', 'outlaw']);
		expect(fitting(session, { characterId: 'owndoctor', label: 'Alive' })).toEqual([1]);
	});

	// Banjo Player
	it('Banjo Player: Everyone Is Drunk goes on the Banjo Player', () => {
		const { session } = grimoire(['banjoplayer', 'cardcounter']);
		expect(fitting(session, { characterId: 'banjoplayer', label: 'Everyone Is Drunk' })).toEqual([
			0
		]);
	});

	// Schoolteacher: only while both living neighbours are good.
	it('Schoolteacher: Cannot Die fits only while both living neighbours are good', () => {
		const tea = { characterId: 'schoolteacher', label: 'Cannot Die' };
		expect(
			fitting(grimoire(['cardcounter', 'schoolteacher', 'deputy', 'outlaw']).session, tea)
		).toEqual([0, 2]);
		expect(
			fitting(grimoire(['cardcounter', 'schoolteacher', 'outlaw', 'deputy']).session, tea)
		).toEqual([]);
	});

	// Tempter: a good Tempter may say the word.
	it('Tempter: Turns Evil fits a good Tempter', () => {
		const { session } = grimoire(['tempter+good', 'cardcounter', 'outlaw']);
		expect(fitting(session, { characterId: 'tempter', label: 'Turns Evil' })).toEqual([0, 1]);
	});

	// Bad Batch, /Fang_Gu: tokens with no target go on their own
	// character.
	it('Bad Batch nights and the Body Hopper’s Once go on their own character', () => {
		const { session } = grimoire(['badbatch', 'bodyhopper', 'cardcounter']);
		expect(fitting(session, { characterId: 'badbatch', label: 'Night 1' })).toEqual([0]);
		expect(fitting(session, { characterId: 'badbatch', label: 'X' })).toEqual([0]);
		expect(fitting(session, { characterId: 'bodyhopper', label: 'Once' })).toEqual([1]);
	});
});

describe('different to last night', () => {
	/** A game where `label` went on seat `on` last night, then New day. */
	function lastNight(cast: string[], characterId: string, label: string, on: number) {
		const first = grimoire(cast);
		const session = run(first.session, first.ctx, {
			type: 'AddReminder',
			seatId: first.seats[on],
			reminder: { characterId, label }
		});
		const dawn = run(session, first.ctx, { type: 'NewDay' });
		return { game: dawn.game, past: pickHistory(dawn.log), seats: first.seats };
	}

	// Crooked Judge: a living player, never the
	// same one two nights running.
	it('the Devil’s Advocate does not choose last night’s player again', () => {
		const reminder = { characterId: 'crookedjudge', label: 'Survives Execution' };
		const { game, past, seats } = lastNight(
			['crookedjudge', 'cardcounter', 'pianoplayer', 'outlaw'],
			reminder.characterId,
			reminder.label,
			1
		);
		expect(reminderTargetMisses(game, reminder, seats[1], characters, past)).toEqual([
			'last-night'
		]);
		expect(reminderTargetMisses(game, reminder, seats[2], characters, past)).toEqual([]);
		// Without last night's game (the first night), nothing is ruled out.
		expect(reminderTargetMisses(game, reminder, seats[1], characters)).toEqual([]);
	});

	// Jailer: a different player each night.
	it('the Jailer does not choose last night’s player again', () => {
		const reminder = { characterId: 'jailer', label: 'Chosen' };
		const { game, past, seats } = lastNight(
			['jailer', 'cardcounter', 'pianoplayer', 'outlaw'],
			reminder.characterId,
			reminder.label,
			3
		);
		expect(reminderTargetMisses(game, reminder, seats[3], characters, past)).toEqual([
			'last-night'
		]);
		expect(reminderTargetMisses(game, reminder, seats[2], characters, past)).toEqual([]);
	});

	// Census Taker: each night a player of a different
	// character type from the previous pick's.
	it('the Census Taker is not shown last night’s character type again', () => {
		const reminder = { characterId: 'censustaker', label: 'Know' };
		const { game, past, seats } = lastNight(
			['censustaker', 'cardcounter', 'pianoplayer', 'hiredhand', 'outlaw'],
			reminder.characterId,
			reminder.label,
			1
		);
		const misses = (i: number) => reminderTargetMisses(game, reminder, seats[i], characters, past);
		expect(misses(1)).toEqual(['previous-pick']);
		expect(misses(2)).toEqual(['previous-pick']);
		expect(misses(3)).toEqual([]);
		expect(misses(4)).toEqual([]);
	});
});

// Trevor, 2026-12-23: a character's own rules say whom it chooses (`chooses`), so the reminder
// marking them fits only those players, until the reminder has a rule of its own.
describe('a reminder that marks whom a character chose', () => {
	const chooser = (rules: object) =>
		new Map(characters).set('deputy', { ...characters.get('deputy')!, rules });

	it('fits only the players the choice names', () => {
		const { session, seats } = grimoire(['deputy', 'cardcounter', 'outlaw!']);
		const fits = (rules: object) =>
			seats.filter(
				(seatId) =>
					!reminderTargetMisses(
						session.game,
						{ characterId: 'deputy', label: 'Safe' },
						seatId,
						chooser(rules)
					).length
			);
		expect(fits({ chooses: { who: 'alive', count: 2, notSelf: true } })).toEqual([seats[1]]);
		expect(fits({ chooses: { who: 'dead', count: 'any' } })).toEqual([seats[2]]);
		expect(
			fits({
				chooses: { who: 'dead', count: 'any' },
				reminderTargets: { Safe: { seat: 'self' } }
			})
		).toEqual([seats[0]]);
	});
});
