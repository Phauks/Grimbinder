/**
 * Night order engine. Rules sources:
 * - Glossary (Dusk, Dawn, Minion Info, Demon Info)
 * - Abilities (the night sheet gives the order)
 * - Holding Fire (normal evil info at any size)
 * - Doomsday Train and /Land Boss (announced after Dawn)
 */
import { describe, expect, it } from 'vitest';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import type { Character } from '#lib/core/data/types.ts';
import {
	afterDawn,
	nightOrder,
	nightStages,
	noTeamInfo,
	sheetWithOwnPlaces,
	suggestedNightPlace,
	type NightOrderInput
} from './night-order.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { MAFIA, WEREWOLF, addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const data = testGameData();
const get = (...ids: string[]) => ids.map((id) => data.byId.get(id)!);
const tb = testGameScript('first-round').characters;

function order(input: Partial<NightOrderInput> & Pick<NightOrderInput, 'inPlay'>) {
	return nightOrder({ night: 'first', sheet: data.nightSheet, players: 8, ...input });
}
const stepIds = (input: Parameters<typeof order>[0]) => order(input).steps.map((s) => s.id);

const homebrew = (extra: Partial<Character>): Character => ({
	id: 'stormwarden',
	name: 'Storm Warden',
	type: 'townsfolk',
	ability: '',
	setup: false,
	reminders: [],
	remindersGlobal: [],
	special: [],
	...extra
});

describe('first night, Trouble Brewing', () => {
	it('runs Dusk, evil info, then characters in sheet order, then Dawn', () => {
		const inPlay = get(
			'apothecary',
			'peepingtom',
			'barkeep',
			'pianoplayer',
			'outlaw',
			'deputy',
			'hiredhand'
		);
		expect(stepIds({ inPlay })).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'apothecary',
			'barkeep',
			'pianoplayer',
			'hiredhand',
			'peepingtom',
			'dawn'
		]);
	});

	it('leaves out characters that do not act tonight (Outlaw, Deputy on the first night)', () => {
		const steps = order({ inPlay: get('outlaw', 'deputy', 'cardcounter') }).steps;
		expect(steps.map((s) => s.id)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'cardcounter',
			'dawn'
		]);
		expect(steps.find((s) => s.id === 'cardcounter')?.reminder).toBe(
			data.byId.get('cardcounter')!.firstNightReminder
		);
	});

	it('has text for every marker', () => {
		for (const step of order({ inPlay: tb }).steps.filter((s) => s.kind === 'marker')) {
			expect(step.reminder, step.id).toMatch(/\w/);
		}
	});
});

describe('other nights', () => {
	it('never has evil info and follows the other-night sheet', () => {
		const inPlay = get(
			'apothecary',
			'deputy',
			'righthand',
			'outlaw',
			'telegraphoperator',
			'pianoplayer',
			'cardcounter'
		);
		expect(stepIds({ night: 'other', inPlay })).toEqual([
			'dusk',
			'apothecary',
			'deputy',
			'righthand',
			'outlaw',
			'telegraphoperator',
			'pianoplayer',
			'dawn'
		]);
	});
});

describe('the 7+ player rule', () => {
	it('skips Minion and Demon info below 7 players, with a reason', () => {
		const result = order({ inPlay: get('apothecary', 'outlaw'), players: 6 });
		expect(result.steps.map((s) => s.id)).toEqual(['dusk', 'apothecary', 'dawn']);
		expect(result.omitted.map((o) => o.id)).toEqual(['minioninfo', 'demoninfo']);
		expect(result.omitted[0].reason).toContain('Fewer than 7 players');
	});

	// Blank Cards: the Demon and Minions do not know each other.
	it('skips them at any player count while Blank Cards is in play, with a reason', () => {
		const result = order({ inPlay: get('apothecary', 'outlaw', 'blankcards'), players: 10 });
		expect(result.steps.map((s) => s.id)).not.toContain('minioninfo');
		expect(result.omitted.map((o) => o.id)).toEqual(['minioninfo', 'demoninfo']);
		expect(result.omitted[0].reason).toBe('Blank Cards: no Henchman or Beast info.');
	});

	// The game file's `informed` (data/ruleset/parts/alignments.ts): a game where no team learns
	// itself has no team info steps at all.
	it('skips them in a game where no team learns its own players, with a reason', () => {
		const result = order({
			inPlay: get('apothecary', 'outlaw'),
			players: 10,
			noTeamInfo: { game: 'X' }
		});
		expect(result.steps.map((s) => s.id)).toEqual(['dusk', 'apothecary', 'dawn']);
		expect(result.omitted[0].reason).toBe('X: no team learns its own players.');
	});

	it('every bundled game has a team that learns itself', () => {
		expect(noTeamInfo(undefined)).toMatchObject({ teamInfoFrom: 7 });
		expect(noTeamInfo({ meta: { game: WEREWOLF } })).toMatchObject({ teamInfoFrom: 0 });
	});

	// G2 (Dec 19 2026 review): a game's own types learn their team in steps of their own.
	it("names each game's own team info steps, one per informed group", () => {
		const teamInfoOf = (game: Ruleset) => noTeamInfo({ meta: { game } }).teamInfo?.map((s) => s.id);
		const ids = (ruleset?: string) =>
			noTeamInfo(ruleset ? { meta: { ruleset } } : undefined).teamInfo?.map((s) => s.id);
		expect(ids()).toEqual(['minioninfo', 'demoninfo']);
		expect(teamInfoOf(WEREWOLF)).toEqual(['werewolfinfo']);
		expect(teamInfoOf(MAFIA)).toEqual(['mafiosoinfo']);
		// Bar the Doors' Helpers wake with the Werewolves; its Vampires on their own.
		expect(ids(BAR_THE_DOORS.id)).toEqual(['werewolfinfo', 'vampireinfo']);
	});

	it("puts a game's own team info step where Minion info goes, in its words", () => {
		const steps = order({
			inPlay: [],
			players: 6,
			...noTeamInfo({ meta: { game: WEREWOLF } })
		}).steps;
		expect(steps.map((s) => s.id)).toEqual(['dusk', 'werewolfinfo', 'dawn']);
		expect(steps[1]).toMatchObject({
			kind: 'marker',
			title: 'Werewolf info',
			team: 'evil',
			reminder: 'Wake the Werewolves together. Show them who is on their team.'
		});
	});

	it('keeps them below 7 in a game whose team learns itself at any number', () => {
		expect(stepIds({ inPlay: [], players: 5, teamInfoFrom: 0 })).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'dawn'
		]);
	});

	it('keeps them at exactly 7', () => {
		expect(stepIds({ inPlay: [], players: 7 })).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'dawn'
		]);
	});

	it('keeps them below 7 when the Holding Fire is in play', () => {
		const steps = order({ inPlay: get('holdingfire', 'outlaw'), players: 5 }).steps;
		expect(steps.map((s) => s.id)).toContain('minioninfo');
		expect(steps.find((s) => s.id === 'demoninfo')?.notes.join(' ')).toContain('Holding Fire');
	});
});

describe('after Dawn', () => {
	it('puts Doomsday Train and Land Boss after Dawn on the first night', () => {
		const steps = order({ inPlay: get('landboss', 'doomsdaytrain', 'cardcounter') }).steps;
		expect(steps.map((s) => s.id)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'cardcounter',
			'dawn',
			'doomsdaytrain',
			'landboss'
		]);
		expect(steps.filter((s) => s.afterDawn).map((s) => s.id)).toEqual([
			'doomsdaytrain',
			'landboss'
		]);
		expect(steps.at(-1)?.notes).toContain('After Dawn: announce this to everyone.');
	});
});

describe('notes at the evil info steps', () => {
	it('mentions Fog Bank, Pretender, Illusionist, Rainmaker and Loose Lips', () => {
		const steps = order({
			inPlay: get('fogbank', 'pretender', 'illusionist', 'rainmaker', 'looselips')
		}).steps;
		const minion = steps.find((s) => s.id === 'minioninfo')!.notes.join(' ');
		const demon = steps.find((s) => s.id === 'demoninfo')!.notes.join(' ');
		// In the order the characters are in play, each from its rules file's `evilInfo`.
		expect(minion).toMatch(/Fog Bank.*Pretender.*Illusionist/);
		expect(minion).not.toMatch(/Rainmaker|Loose Lips/);
		expect(demon).toMatch(/Rainmaker/);
		expect(demon).toMatch(/Loose Lips/);
	});

	it('reads a homebrew character’s own evilInfo note', () => {
		const [cardcounter] = get('cardcounter');
		const homebrew = {
			...cardcounter,
			id: 'lantern',
			name: 'Lantern',
			rules: { evilInfo: { notes: { demoninfo: 'show the Demon one more bluff.' } } }
		};
		const steps = order({ inPlay: [...get('outlaw'), homebrew] }).steps;
		expect(steps.find((s) => s.id === 'demoninfo')!.notes).toContain(
			'Lantern: show the Demon one more bluff.'
		);
		expect(steps.find((s) => s.id === 'minioninfo')!.notes).not.toContain(
			'Lantern: show the Demon one more bluff.'
		);
	});
});

describe('custom order from _meta', () => {
	it('follows the script order and keeps unlisted characters in their standard place', () => {
		const inPlay = get('apothecary', 'barkeep', 'cardcounter', 'pianoplayer', 'outlaw');
		const result = order({
			inPlay,
			customOrder: [
				'dusk',
				'cardcounter',
				'minioninfo',
				'demoninfo',
				'apothecary',
				'barkeep',
				'dawn'
			]
		});
		expect(result.steps.map((s) => s.id)).toEqual([
			'dusk',
			'cardcounter',
			'pianoplayer',
			'minioninfo',
			'demoninfo',
			'apothecary',
			'barkeep',
			'dawn'
		]);
		expect(result.steps.find((s) => s.id === 'cardcounter')?.placement).toBe('custom-order');
		expect(result.steps.find((s) => s.id === 'pianoplayer')?.notes[0]).toContain(
			'Not in the script’s own night order'
		);
	});

	it('adds missing Dusk and Dawn and still skips evil info below 7', () => {
		const result = order({
			inPlay: get('apothecary'),
			players: 5,
			customOrder: ['apothecary', 'minioninfo']
		});
		expect(result.steps.map((s) => s.id)).toEqual(['dusk', 'apothecary', 'dawn']);
	});
});

describe('evil info left out of a custom order', () => {
	// Wiki: Minion and Demon info come with the
	// first night, so left out of a script's own order they stay ahead of its steps instead of
	// following a step the script moved late.
	it('keeps Minion and Demon info ahead of the script steps when an early step is listed last', () => {
		expect(
			stepIds({
				inPlay: get('apothecary', 'cardcounter', 'jackofalltrades', 'outlaw', 'barkeep'),
				customOrder: ['dusk', 'apothecary', 'barkeep', 'cardcounter', 'jackofalltrades', 'dawn']
			})
		).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'apothecary',
			'barkeep',
			'cardcounter',
			'jackofalltrades',
			'dawn'
		]);
	});

	it('does the same when a homebrew step placed before them is listed last', () => {
		const seer = homebrew({
			id: 'palantirseer',
			name: 'Palantir Seer',
			ability: 'Once per game, at night, choose a good character: gain that ability.',
			firstNightReminder: 'The Palantir Seer may choose a character.'
		});
		const result = order({
			official: data.byId,
			inPlay: [seer, ...get('apothecary', 'cardcounter', 'outlaw')],
			customOrder: ['dusk', 'apothecary', 'cardcounter', 'palantirseer', 'dawn']
		});
		expect(result.steps.map((s) => s.id)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'apothecary',
			'cardcounter',
			'palantirseer',
			'dawn'
		]);
	});
});

describe('homebrew characters', () => {
	// TPI publishes no night numbers for official characters, so a homebrew number cannot be
	// matched against them: the step goes before Dawn for the Storyteller to check.
	it('places homebrew with or without a number before Dawn with a note', () => {
		const noNumber = homebrew({ otherNightReminder: 'x' });
		const r1 = order({ night: 'other', inPlay: [noNumber, ...get('outlaw')] });
		expect(r1.steps.map((s) => s.id)).toEqual(['dusk', 'outlaw', 'stormwarden', 'dawn']);
		expect(r1.steps[2]).toMatchObject({ placement: 'unplaced' });
		const numbered = homebrew({ firstNight: 3, firstNightReminder: 'Wake the Storm Warden.' });
		const r2 = order({ inPlay: [numbered, ...get('cardcounter', 'doomsdaytrain')] });
		expect(r2.steps.map((s) => s.id)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'cardcounter',
			'stormwarden',
			'dawn',
			'doomsdaytrain'
		]);
		expect(r2.steps[4]).toMatchObject({
			placement: 'unplaced',
			reminder: 'Wake the Storm Warden.'
		});
		expect(r2.steps[4].notes[0]).toContain('Check the order');
	});

	// L74: with the official characters to compare, a homebrew step goes by its ability text
	// into its band of the night, beside the official characters most like it; the note says
	// why. Worded as the Deputy is.
	it('places homebrew by its ability text beside the official characters most like it', () => {
		const warden = homebrew({
			ability: 'Each night*, choose a player (not yourself): they are safe from the Demon tonight.',
			otherNightReminder: 'The Storm Warden chooses a player.'
		});
		const steps = order({
			night: 'other',
			official: data.byId,
			inPlay: [warden, ...get('apothecary', 'deputy', 'outlaw', 'pianoplayer')]
		}).steps;
		expect(steps.map((s) => s.id)).toEqual([
			'dusk',
			'apothecary',
			'stormwarden',
			'deputy',
			'outlaw',
			'pianoplayer',
			'dawn'
		]);
		const step = steps.find((s) => s.id === 'stormwarden')!;
		expect(step.placement).toBe('unplaced');
		expect(step.notes[0]).toMatch(
			/^Before the abilities it can poison, protect or take away, near the .*\. Check the order\.$/
		);
	});

	it('wakes on number alone, and notes the missing text', () => {
		const steps = order({ inPlay: [homebrew({ firstNight: 100 })] }).steps;
		expect(steps.find((s) => s.id === 'stormwarden')?.notes).toContain(
			'No night text for this character tonight.'
		);
	});

	it('uses TPI order for an official id even if a script copies it with a number', () => {
		const cardcounter = { ...data.byId.get('cardcounter')!, firstNight: 1 };
		expect(stepIds({ inPlay: [cardcounter, ...get('apothecary')] })).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'apothecary',
			'cardcounter',
			'dawn'
		]);
	});
});

// M59: a custom character says where it wakes with its own `nightOrder`: right after another
// character's step or a night marker, even one not in play.
describe('a custom character placed by its own night position', () => {
	const warden = homebrew({
		otherNightReminder: 'The Storm Warden chooses a player.',
		rules: { nightOrder: { other: { after: 'deputy' } } }
	});

	it('wakes right after the step it names, as a sheet step', () => {
		const r = order({
			night: 'other',
			inPlay: [warden, ...get('deputy', 'outlaw', 'pianoplayer')]
		});
		expect(r.steps.map((s) => s.id)).toEqual([
			'dusk',
			'deputy',
			'stormwarden',
			'outlaw',
			'pianoplayer',
			'dawn'
		]);
		expect(r.steps[2]).toMatchObject({ placement: 'night-sheet', notes: [] });
	});

	it('follows a chain through characters that are not in play', () => {
		const lantern = homebrew({
			id: 'lantern',
			name: 'Lantern',
			otherNightReminder: 'x',
			rules: { nightOrder: { other: { after: 'stormwarden' } } }
		});
		const list = sheetWithOwnPlaces(['dusk', 'deputy', 'outlaw', 'dawn'], 'other', [
			lantern,
			warden
		]);
		expect(list).toEqual(['dusk', 'deputy', 'stormwarden', 'lantern', 'outlaw', 'dawn']);
		// Not placed when nothing leads back to the sheet.
		expect(sheetWithOwnPlaces(['dusk', 'dawn'], 'other', [lantern])).toEqual(['dusk', 'dawn']);
	});

	// Last Orders' Musical Chairs, named after a step the rest of the night follows too, woke last.
	it('goes right after the step it names, before the one the rest of the night follows', () => {
		const after = (id: string, step: string) =>
			homebrew({ id, otherNightReminder: 'x', rules: { nightOrder: { other: { after: step } } } });
		const chain = [after('fog', 'deputy'), after('rider', 'fog'), after('chairs', 'deputy')];
		for (const known of [chain, [...chain].reverse()])
			expect(sheetWithOwnPlaces(['dusk', 'deputy', 'dawn'], 'other', known)).toEqual([
				'dusk',
				'deputy',
				'chairs',
				'fog',
				'rider',
				'dawn'
			]);
	});

	it('goes at the end of its stage when the step it names is unknown', () => {
		const lost = homebrew({
			otherNightReminder: 'x',
			rules: { nightOrder: { other: { stage: 'impairs', after: 'nosuchcharacter' } } }
		});
		// The Apothecary and Landlady poison or protect; the Outlaw's stage, Demon kills, comes later.
		const r = order({
			night: 'other',
			inPlay: [lost, ...get('apothecary', 'landlady', 'outlaw')],
			official: data.byId
		});
		const ids = r.steps.map((s) => s.id);
		expect(ids.indexOf('stormwarden')).toBeGreaterThan(ids.indexOf('landlady'));
		expect(ids.indexOf('stormwarden')).toBeLessThan(ids.indexOf('outlaw'));
		expect(r.steps[ids.indexOf('stormwarden')]).toMatchObject({ placement: 'night-sheet' });
	});

	it('announces a character placed after Dawn as the day begins', () => {
		const herald = homebrew({
			id: 'herald',
			firstNightReminder: 'Declare the Herald.',
			rules: { nightOrder: { first: { after: 'dawn' } } }
		});
		expect(afterDawn({ firstNight: ['dusk', 'dawn'], otherNight: [] }, 'first', [herald])).toEqual([
			'herald'
		]);
		const steps = order({ inPlay: [herald, ...get('cardcounter')] }).steps;
		expect(steps.at(-1)).toMatchObject({ id: 'herald', afterDawn: true });
	});
});

describe('night stages (the Character builder)', () => {
	it('lists each stage in order with the marker steps where they fall', () => {
		const parts = nightStages(data.nightSheet.firstNight, 'first', data.characters);
		const names = parts.map((p) => (p.kind === 'marker' ? p.id : p.stage));
		expect(names.slice(0, 3)).toEqual(['dusk', 'rules', 'watches']);
		expect(names.indexOf('minioninfo')).toBeLessThan(names.indexOf('minion-info'));
		expect(names.indexOf('demoninfo')).toBeLessThan(names.indexOf('demon-info'));
		expect(names.at(-2)).toBe('dawn');
		expect(names.at(-1)).toBe('announces');
	});

	it('puts every sheet character in its own stage, in sheet order', () => {
		const list = data.nightSheet.otherNight;
		const parts = nightStages(list, 'other', data.characters);
		const impairs = parts.find((p) => p.kind === 'stage' && p.stage === 'impairs');
		expect(impairs?.kind === 'stage' && impairs.steps).toContain('deputy');
		const steps = parts.flatMap((p) => (p.kind === 'stage' ? p.steps : []));
		// The Lantern Bearer and the Tracker act among the steps of another stage.
		const inStage = (id: string) => data.byId.has(id) && !['lanternbearer', 'tracker'].includes(id);
		expect(steps.filter(inStage)).toEqual(list.filter(inStage));
		expect([...steps].sort()).toEqual(list.filter((id) => data.byId.has(id)).sort());
	});

	it('suggests a stage from the ability for a character with no place of its own', () => {
		const guard = homebrew({
			id: 'guard',
			ability: 'Each night*, choose a player (not yourself): they are safe from the Demon tonight.',
			otherNightReminder: 'x'
		});
		const place = suggestedNightPlace(guard, 'other', data.nightSheet, data.byId);
		expect(place?.stage).toBe('impairs');
	});
});

describe('Storyteller overrides', () => {
	const inPlay = get('apothecary', 'barkeep', 'cardcounter', 'outlaw');

	it('hides, edits, moves and adds steps', () => {
		const result = order({
			inPlay,
			overrides: [
				{ kind: 'hide', id: 'barkeep' },
				{ kind: 'edit', id: 'cardcounter', text: 'Show 1 finger.' },
				{ kind: 'move', id: 'apothecary', after: 'cardcounter' },
				{ kind: 'add', id: 'custom-1', text: 'Check the bag.', title: 'Bag check', after: 'dusk' },
				{
					kind: 'add',
					id: 'custom-2',
					text: 'Wake the Outlaw to wave.',
					characterId: 'outlaw',
					after: 'nowhere'
				}
			]
		});
		expect(result.steps.map((s) => s.id)).toEqual([
			'dusk',
			'custom-1',
			'minioninfo',
			'demoninfo',
			'cardcounter',
			'apothecary',
			'custom-2',
			'dawn'
		]);
		expect(result.steps.find((s) => s.id === 'cardcounter')).toMatchObject({
			reminder: 'Show 1 finger.',
			overridden: 'edited'
		});
		expect(result.steps.find((s) => s.id === 'apothecary')?.overridden).toBe('moved');
		expect(result.steps.find((s) => s.id === 'custom-1')).toMatchObject({
			kind: 'custom',
			title: 'Bag check',
			overridden: 'added'
		});
		expect(result.steps.find((s) => s.id === 'custom-2')?.character?.id).toBe('outlaw');
		expect(result.omitted).toEqual([{ id: 'barkeep', reason: 'Hidden by the Storyteller.' }]);
	});

	it('applies an override only to the night it names', () => {
		const overrides = [{ kind: 'hide' as const, id: 'apothecary', night: 'other' as const }];
		expect(stepIds({ inPlay, overrides })).toContain('apothecary');
		expect(stepIds({ night: 'other', inPlay, overrides })).not.toContain('apothecary');
	});

	it('recomputes after-Dawn when a step is moved past Dawn', () => {
		const steps = order({
			inPlay,
			overrides: [{ kind: 'move', id: 'cardcounter', after: 'dawn' }]
		}).steps;
		expect(steps.at(-1)).toMatchObject({ id: 'cardcounter', afterDawn: true });
	});
});

describe('every character on the full sheet', () => {
	it('appears once, in TPI order, for both nights', () => {
		for (const night of ['first', 'other'] as const) {
			const steps = nightOrder({
				night,
				sheet: data.nightSheet,
				inPlay: data.characters,
				players: 15,
				wholeSheet: true
			}).steps;
			expect(steps.map((s) => s.id)).toEqual(
				night === 'first' ? data.nightSheet.firstNight : data.nightSheet.otherNight
			);
		}
	});
});
