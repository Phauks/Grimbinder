import { describe, expect, it } from 'vitest';
import type { Character, Script } from '#lib/core/data/types.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { remindersEndingAt, remindersRunOutByDawn } from './reminder-ends.ts';

const data = testGameData();

/** The labels of `characterId`'s reminders on the board. */
function labelsOf(s: Scenario, characterId: string): string[] {
	return s.game.seating.flatMap((id) =>
		s.game.seats[id].reminders.filter((r) => r.characterId === characterId).map((r) => r.label)
	);
}

describe('reminderEnds', () => {
	it('reads each label with dawn or dusk, and reports the rest', () => {
		const ok = parseCharacterRules({ reminderEnds: { Safe: 'dawn' } }, 'rules', new Issues(), [
			'Safe'
		]);
		expect(ok?.reminderEnds).toEqual({ Safe: 'dawn' });
		const issues = new Issues();
		parseCharacterRules(
			{ reminderEnds: { Safe: 'dawn', Gone: 'dusk', Other: 'noon' } },
			'rules',
			issues,
			['Safe', 'Other']
		);
		expect(issues.list.map((i) => i.split(': ')[0])).toEqual([
			'rules.reminderEnds.Gone',
			'rules.reminderEnds.Other'
		]);
	});

	it('lists the reminders that come off at dawn and at dusk', () => {
		const s = scenario(['deputy', 'cardcounter', 'outlaw', 'pianoplayer', 'apothecary'])
			.reminder('cardcounter', 'deputy', 'Safe')
			.poisoned('pianoplayer')
			.reminder('outlaw', 'outlaw', 'Dead');
		const reminderOf = (seat: string, characterId: string) =>
			s.game.seats[s.seat(seat)].reminders.find((r) => r.characterId === characterId)!.reminderId;
		expect(remindersEndingAt(s.game, 'dawn', s.characters)).toEqual([
			reminderOf('cardcounter', 'deputy')
		]);
		expect(remindersEndingAt(s.game, 'dusk', s.characters)).toEqual([
			reminderOf('pianoplayer', 'apothecary')
		]);
	});

	it('takes dawn reminders off at a new day and dusk ones at dusk', () => {
		const s = scenario(['deputy', 'cardcounter', 'outlaw', 'pianoplayer', 'apothecary'])
			.reminder('cardcounter', 'deputy', 'Safe')
			.poisoned('pianoplayer');
		const day = s.newDay();
		expect(labelsOf(day, 'deputy')).toEqual([]);
		expect(labelsOf(day, 'apothecary')).toEqual(['Poisoned']);
		const night = day.dusk();
		expect(labelsOf(night, 'apothecary')).toEqual([]);
		// Dusk with nothing to take off changes nothing.
		expect(night.dusk().session.log).toBe(night.session.log);
	});

	it('leaves every reminder when the Storyteller turns timed reminders off', () => {
		// Settings › Take reminders off on time, off (Trevor, 2026-11-02): New day and Dusk change
		// no tokens, the Poll Watcher's swap included.
		const s = scenario(['deputy', 'cardcounter', 'outlaw', 'pollwatcher', 'apothecary'])
			.reminder('cardcounter', 'deputy', 'Safe')
			.poisoned('cardcounter');
		const day = s.do({ type: 'NewDay', keepReminders: true });
		expect(labelsOf(day, 'deputy')).toEqual(['Safe']);
		expect(labelsOf(day, 'pollwatcher')).toEqual(labelsOf(s, 'pollwatcher'));
		expect(day.game.pastDays).toHaveLength(s.game.pastDays.length + 1);
		// With the setting on, the same dawn changes the Poll Watcher's tokens.
		expect(labelsOf(s.newDay(), 'pollwatcher')).not.toEqual(labelsOf(s, 'pollwatcher'));
		const night = day.do({ type: 'Dusk', keepReminders: true });
		expect(labelsOf(night, 'apothecary')).toEqual(['Poisoned']);
	});

	it('asks at dawn about the tokens that ran out, and leaves them on the board', () => {
		// Settings › Remove reminders that run out, Ask at dawn to remove (Trevor, 2026-11-03).
		// Deputy
		// Apothecary
		const s = scenario(['deputy', 'cardcounter', 'outlaw', 'pianoplayer', 'apothecary'])
			.reminder('cardcounter', 'deputy', 'Safe')
			.poisoned('pianoplayer');
		const reminderOf = (at: Scenario, characterId: string) =>
			at.game.seating
				.flatMap((id) => at.game.seats[id].reminders)
				.find((r) => r.characterId === characterId)!.reminderId;
		// Tonight's Poisoned was placed after the last dawn: its dusk has not passed yet.
		expect(remindersRunOutByDawn(s.game, s.characters)).toEqual([reminderOf(s, 'deputy')]);
		const day = s.do({ type: 'NewDay', askReminders: true });
		expect(labelsOf(day, 'deputy')).toEqual(['Safe']);
		// Dusk kept the Poisoned (the setting keeps it for the Storyteller): the next dawn asks.
		const night = day.do({ type: 'Dusk', keepReminders: true });
		expect(labelsOf(night, 'apothecary')).toEqual(['Poisoned']);
		expect(remindersRunOutByDawn(night.game, night.characters)).toEqual([
			reminderOf(night, 'deputy'),
			reminderOf(night, 'apothecary')
		]);
	});

	it('keeps a dawn token a jinx in play reads by day until dusk', () => {
		// Stampede#Related_Jinxes: Stampede executing the player the
		// Deputy protects ends the game, so the Safe stays through the day.
		const script: Script = {
			entries: ['deputy', 'cardcounter', 'stampede', 'pianoplayer'].map(official)
		};
		const s = scenario(['deputy', 'cardcounter', 'stampede', 'pianoplayer'], { script }).reminder(
			'cardcounter',
			'deputy',
			'Safe'
		);
		expect(labelsOf(s.newDay(), 'deputy')).toEqual(['Safe']);
		expect(labelsOf(s.newDay().dusk(), 'deputy')).toEqual([]);
	});

	it('keeps a dusk-after-dawn token through the dusk of the day it was placed', () => {
		// Banjo Player: the drunkenness lasts until dusk the day
		// after the execution, not the dusk that ends the execution's day.
		const s = scenario(['banjoplayer', 'cardcounter', 'outlaw', 'pianoplayer', 'apothecary'])
			.newDay()
			.reminder('cardcounter', 'banjoplayer', 'Everyone Is Drunk');
		expect(labelsOf(s.dusk(), 'banjoplayer')).toEqual(['Everyone Is Drunk']);
		expect(labelsOf(s.dusk().newDay(), 'banjoplayer')).toEqual(['Everyone Is Drunk']);
		expect(labelsOf(s.dusk().newDay().dusk(), 'banjoplayer')).toEqual([]);
	});

	it('keeps a Coffee Wagon token placed before the night through its Dusk step', () => {
		// Coffee Wagon: the effect lasts until dusk, so a token put
		// out before the night's Dusk step is ticked still holds tonight and the next day.
		const s = scenario([
			'coffeewagon',
			'cardcounter',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]).reminder('cardcounter', 'coffeewagon', 'Acts Twice');
		expect(labelsOf(s.dusk(), 'coffeewagon')).toEqual(['Acts Twice']);
		expect(labelsOf(s.dusk().newDay().dusk(), 'coffeewagon')).toEqual([]);
	});

	it('takes an owner-dies token off when its owner dies, by any death, and not before', () => {
		// Jack of All Trades: the Jack of All Trades's death sobers the
		// player they made drunk.
		const s = scenario(['jackofalltrades', 'cardcounter', 'outlaw', 'pianoplayer', 'apothecary'])
			.reminder('cardcounter', 'jackofalltrades', 'Drunk')
			.newDay();
		expect(labelsOf(s.dusk().newDay(), 'jackofalltrades')).toEqual(['Drunk']);
		expect(labelsOf(s.dies('pianoplayer', 'outlaw'), 'jackofalltrades')).toEqual(['Drunk']);
		expect(labelsOf(s.execute('jackofalltrades'), 'jackofalltrades')).toEqual([]);
	});

	it('follows a custom character’s own reminderEnds', () => {
		const brew: Character = {
			...(data.byId.get('deputy') as Character),
			id: 'warden',
			name: 'Warden',
			reminders: ['Guarded'],
			rules: parseCharacterRules({ reminderEnds: { Guarded: 'dusk' } }, 'warden', new Issues())
		};
		const script: Script = {
			entries: [{ kind: 'custom', character: brew }, ...['cardcounter', 'outlaw'].map(official)]
		};
		const s = scenario(['warden', 'cardcounter', 'outlaw'], { script }).reminder(
			'cardcounter',
			'warden',
			'Guarded'
		);
		expect(labelsOf(s.newDay(), 'warden')).toEqual(['Guarded']);
		expect(labelsOf(s.dusk(), 'warden')).toEqual([]);
	});
});

function official(id: string) {
	return { kind: 'official' as const, id };
}
