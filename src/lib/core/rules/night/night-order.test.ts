/**
 * Night order engine. Rules sources:
 * - https://wiki.bloodontheclocktower.com/Glossary (Dusk, Dawn, Minion Info, Demon Info)
 * - https://wiki.bloodontheclocktower.com/Abilities (the night sheet gives the order)
 * - https://wiki.bloodontheclocktower.com/Toymaker (normal evil info at any size)
 * - https://wiki.bloodontheclocktower.com/Leviathan and /Vizier (announced after Dawn)
 */
import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { editionScript } from '#lib/core/data/script.ts';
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

const data = committedGameData();
const get = (...ids: string[]) => ids.map((id) => data.byId.get(id)!);
const tb = editionScript('tb', data)!.characters;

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
		const inPlay = get('poisoner', 'spy', 'washerwoman', 'empath', 'imp', 'monk', 'butler');
		expect(stepIds({ inPlay })).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'poisoner',
			'washerwoman',
			'empath',
			'butler',
			'spy',
			'dawn'
		]);
	});

	it('leaves out characters that do not act tonight (Imp, Monk on the first night)', () => {
		const steps = order({ inPlay: get('imp', 'monk', 'chef') }).steps;
		expect(steps.map((s) => s.id)).toEqual(['dusk', 'minioninfo', 'demoninfo', 'chef', 'dawn']);
		expect(steps.find((s) => s.id === 'chef')?.reminder).toBe(
			data.byId.get('chef')!.firstNightReminder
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
		const inPlay = get('poisoner', 'monk', 'scarletwoman', 'imp', 'ravenkeeper', 'empath', 'chef');
		expect(stepIds({ night: 'other', inPlay })).toEqual([
			'dusk',
			'poisoner',
			'monk',
			'scarletwoman',
			'imp',
			'ravenkeeper',
			'empath',
			'dawn'
		]);
	});
});

describe('the 7+ player rule', () => {
	it('skips Minion and Demon info below 7 players, with a reason', () => {
		const result = order({ inPlay: get('poisoner', 'imp'), players: 6 });
		expect(result.steps.map((s) => s.id)).toEqual(['dusk', 'poisoner', 'dawn']);
		expect(result.omitted.map((o) => o.id)).toEqual(['minioninfo', 'demoninfo']);
		expect(result.omitted[0].reason).toContain('Fewer than 7 players');
	});

	// https://wiki.bloodontheclocktower.com/Tor: the Demon and Minions do not know each other.
	it('skips them at any player count while Tor is in play, with a reason', () => {
		const result = order({ inPlay: get('poisoner', 'imp', 'tor'), players: 10 });
		expect(result.steps.map((s) => s.id)).not.toContain('minioninfo');
		expect(result.omitted.map((o) => o.id)).toEqual(['minioninfo', 'demoninfo']);
		expect(result.omitted[0].reason).toBe('Tor: no Minion or Demon info.');
	});

	// The game file's `informed` (data/ruleset/parts/alignments.ts): a game where no team learns
	// itself has no team info steps at all.
	it('skips them in a game where no team learns its own players, with a reason', () => {
		const result = order({
			inPlay: get('poisoner', 'imp'),
			players: 10,
			noTeamInfo: { game: 'X' }
		});
		expect(result.steps.map((s) => s.id)).toEqual(['dusk', 'poisoner', 'dawn']);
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

	it('keeps them below 7 when the Toymaker is in play', () => {
		const steps = order({ inPlay: get('toymaker', 'imp'), players: 5 }).steps;
		expect(steps.map((s) => s.id)).toContain('minioninfo');
		expect(steps.find((s) => s.id === 'demoninfo')?.notes.join(' ')).toContain('Toymaker');
	});
});

describe('after Dawn', () => {
	it('puts Leviathan and Vizier after Dawn on the first night', () => {
		const steps = order({ inPlay: get('vizier', 'leviathan', 'chef') }).steps;
		expect(steps.map((s) => s.id)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'chef',
			'dawn',
			'leviathan',
			'vizier'
		]);
		expect(steps.filter((s) => s.afterDawn).map((s) => s.id)).toEqual(['leviathan', 'vizier']);
		expect(steps.at(-1)?.notes).toContain('After Dawn: announce this to everyone.');
	});
});

describe('notes at the evil info steps', () => {
	it('mentions Poppy Grower, Lunatic, Magician, Summoner and Snitch', () => {
		const steps = order({
			inPlay: get('poppygrower', 'lunatic', 'magician', 'summoner', 'snitch')
		}).steps;
		const minion = steps.find((s) => s.id === 'minioninfo')!.notes.join(' ');
		const demon = steps.find((s) => s.id === 'demoninfo')!.notes.join(' ');
		// In the order the characters are in play, each from its rules file's `evilInfo`.
		expect(minion).toMatch(/Poppy Grower.*Lunatic.*Magician/);
		expect(minion).not.toMatch(/Summoner|Snitch/);
		expect(demon).toMatch(/Summoner/);
		expect(demon).toMatch(/Snitch/);
	});

	it('reads a homebrew character’s own evilInfo note', () => {
		const [chef] = get('chef');
		const homebrew = {
			...chef,
			id: 'lantern',
			name: 'Lantern',
			rules: { evilInfo: { notes: { demoninfo: 'show the Demon one more bluff.' } } }
		};
		const steps = order({ inPlay: [...get('imp'), homebrew] }).steps;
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
		const inPlay = get('poisoner', 'washerwoman', 'chef', 'empath', 'imp');
		const result = order({
			inPlay,
			customOrder: ['dusk', 'chef', 'minioninfo', 'demoninfo', 'poisoner', 'washerwoman', 'dawn']
		});
		expect(result.steps.map((s) => s.id)).toEqual([
			'dusk',
			'chef',
			'empath',
			'minioninfo',
			'demoninfo',
			'poisoner',
			'washerwoman',
			'dawn'
		]);
		expect(result.steps.find((s) => s.id === 'chef')?.placement).toBe('custom-order');
		expect(result.steps.find((s) => s.id === 'empath')?.notes[0]).toContain(
			'Not in the script’s own night order'
		);
	});

	it('adds missing Dusk and Dawn and still skips evil info below 7', () => {
		const result = order({
			inPlay: get('poisoner'),
			players: 5,
			customOrder: ['poisoner', 'minioninfo']
		});
		expect(result.steps.map((s) => s.id)).toEqual(['dusk', 'poisoner', 'dawn']);
	});
});

describe('evil info left out of a custom order', () => {
	// Wiki (https://wiki.bloodontheclocktower.com/Glossary): Minion and Demon info come with the
	// first night, so left out of a script's own order they stay ahead of its steps instead of
	// following a step the script moved late.
	// Wiki: "Shorthand on the night sheet representing the information that the Minions receive on the first night if there are seven or more players."
	it('keeps Minion and Demon info ahead of the script steps when an early step is listed last', () => {
		expect(
			stepIds({
				inPlay: get('poisoner', 'chef', 'philosopher', 'imp', 'washerwoman'),
				customOrder: ['dusk', 'poisoner', 'washerwoman', 'chef', 'philosopher', 'dawn']
			})
		).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'poisoner',
			'washerwoman',
			'chef',
			'philosopher',
			'dawn'
		]);
	});

	// Wiki: "Shorthand on the night sheet representing the information that the Demon receives on the first night, if there are seven or more players."
	it('does the same when a homebrew step placed before them is listed last', () => {
		const seer = homebrew({
			id: 'palantirseer',
			name: 'Palantir Seer',
			ability: 'Once per game, at night, choose a good character: gain that ability.',
			firstNightReminder: 'The Palantir Seer may choose a character.'
		});
		const result = order({
			official: data.byId,
			inPlay: [seer, ...get('poisoner', 'chef', 'imp')],
			customOrder: ['dusk', 'poisoner', 'chef', 'palantirseer', 'dawn']
		});
		expect(result.steps.map((s) => s.id)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'poisoner',
			'chef',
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
		const r1 = order({ night: 'other', inPlay: [noNumber, ...get('imp')] });
		expect(r1.steps.map((s) => s.id)).toEqual(['dusk', 'imp', 'stormwarden', 'dawn']);
		expect(r1.steps[2]).toMatchObject({ placement: 'unplaced' });
		const numbered = homebrew({ firstNight: 3, firstNightReminder: 'Wake the Storm Warden.' });
		const r2 = order({ inPlay: [numbered, ...get('chef', 'leviathan')] });
		expect(r2.steps.map((s) => s.id)).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'chef',
			'stormwarden',
			'dawn',
			'leviathan'
		]);
		expect(r2.steps[4]).toMatchObject({
			placement: 'unplaced',
			reminder: 'Wake the Storm Warden.'
		});
		expect(r2.steps[4].notes[0]).toContain('Check the order');
	});

	// L74: with the official characters to compare, a homebrew step goes by its ability text
	// into its band of the night, beside the official characters most like it; the note says
	// why. Worded as the Monk is (https://wiki.bloodontheclocktower.com/Monk).
	it('places homebrew by its ability text beside the official characters most like it', () => {
		const warden = homebrew({
			ability: 'Each night*, choose a player (not yourself): they are safe from the Demon tonight.',
			otherNightReminder: 'The Storm Warden chooses a player.'
		});
		const steps = order({
			night: 'other',
			official: data.byId,
			inPlay: [warden, ...get('poisoner', 'monk', 'imp', 'empath')]
		}).steps;
		expect(steps.map((s) => s.id)).toEqual([
			'dusk',
			'poisoner',
			'stormwarden',
			'monk',
			'imp',
			'empath',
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
		const chef = { ...data.byId.get('chef')!, firstNight: 1 };
		expect(stepIds({ inPlay: [chef, ...get('poisoner')] })).toEqual([
			'dusk',
			'minioninfo',
			'demoninfo',
			'poisoner',
			'chef',
			'dawn'
		]);
	});
});

// M59: a custom character says where it wakes with its own `nightOrder`: right after another
// character's step or a night marker, even one not in play.
describe('a custom character placed by its own night position', () => {
	const warden = homebrew({
		otherNightReminder: 'The Storm Warden chooses a player.',
		rules: { nightOrder: { other: { after: 'monk' } } }
	});

	it('wakes right after the step it names, as a sheet step', () => {
		const r = order({ night: 'other', inPlay: [warden, ...get('monk', 'imp', 'empath')] });
		expect(r.steps.map((s) => s.id)).toEqual([
			'dusk',
			'monk',
			'stormwarden',
			'imp',
			'empath',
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
		const list = sheetWithOwnPlaces(['dusk', 'monk', 'imp', 'dawn'], 'other', [lantern, warden]);
		expect(list).toEqual(['dusk', 'monk', 'stormwarden', 'lantern', 'imp', 'dawn']);
		// Not placed when nothing leads back to the sheet.
		expect(sheetWithOwnPlaces(['dusk', 'dawn'], 'other', [lantern])).toEqual(['dusk', 'dawn']);
	});

	it('goes at the end of its stage when the step it names is unknown', () => {
		const lost = homebrew({
			otherNightReminder: 'x',
			rules: { nightOrder: { other: { stage: 'impairs', after: 'nosuchcharacter' } } }
		});
		// The Poisoner and Monk poison or protect; the Imp's stage, Demon kills, comes later.
		const r = order({
			night: 'other',
			inPlay: [lost, ...get('poisoner', 'monk', 'imp')],
			official: data.byId
		});
		const ids = r.steps.map((s) => s.id);
		expect(ids.indexOf('stormwarden')).toBeGreaterThan(ids.indexOf('monk'));
		expect(ids.indexOf('stormwarden')).toBeLessThan(ids.indexOf('imp'));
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
		const steps = order({ inPlay: [herald, ...get('chef')] }).steps;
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
		expect(impairs?.kind === 'stage' && impairs.steps).toContain('monk');
		const steps = parts.flatMap((p) => (p.kind === 'stage' ? p.steps : []));
		const sheetChars = list.filter((id) => data.byId.has(id));
		expect(steps).toEqual(sheetChars);
	});

	it('suggests a stage from the ability for a character with no place of its own', () => {
		// The Monk's own ability text, on a custom character with no night position.
		const guard = homebrew({
			id: 'guard',
			ability: data.byId.get('monk')!.ability,
			otherNightReminder: 'x'
		});
		const place = suggestedNightPlace(guard, 'other', data.nightSheet, data.byId);
		expect(place?.stage).toBe('impairs');
	});
});

describe('Storyteller overrides', () => {
	const inPlay = get('poisoner', 'washerwoman', 'chef', 'imp');

	it('hides, edits, moves and adds steps', () => {
		const result = order({
			inPlay,
			overrides: [
				{ kind: 'hide', id: 'washerwoman' },
				{ kind: 'edit', id: 'chef', text: 'Show 1 finger.' },
				{ kind: 'move', id: 'poisoner', after: 'chef' },
				{ kind: 'add', id: 'custom-1', text: 'Check the bag.', title: 'Bag check', after: 'dusk' },
				{
					kind: 'add',
					id: 'custom-2',
					text: 'Wake the Imp to wave.',
					characterId: 'imp',
					after: 'nowhere'
				}
			]
		});
		expect(result.steps.map((s) => s.id)).toEqual([
			'dusk',
			'custom-1',
			'minioninfo',
			'demoninfo',
			'chef',
			'poisoner',
			'custom-2',
			'dawn'
		]);
		expect(result.steps.find((s) => s.id === 'chef')).toMatchObject({
			reminder: 'Show 1 finger.',
			overridden: 'edited'
		});
		expect(result.steps.find((s) => s.id === 'poisoner')?.overridden).toBe('moved');
		expect(result.steps.find((s) => s.id === 'custom-1')).toMatchObject({
			kind: 'custom',
			title: 'Bag check',
			overridden: 'added'
		});
		expect(result.steps.find((s) => s.id === 'custom-2')?.character?.id).toBe('imp');
		expect(result.omitted).toEqual([{ id: 'washerwoman', reason: 'Hidden by the Storyteller.' }]);
	});

	it('applies an override only to the night it names', () => {
		const overrides = [{ kind: 'hide' as const, id: 'poisoner', night: 'other' as const }];
		expect(stepIds({ inPlay, overrides })).toContain('poisoner');
		expect(stepIds({ night: 'other', inPlay, overrides })).not.toContain('poisoner');
	});

	it('recomputes after-Dawn when a step is moved past Dawn', () => {
		const steps = order({ inPlay, overrides: [{ kind: 'move', id: 'chef', after: 'dawn' }] }).steps;
		expect(steps.at(-1)).toMatchObject({ id: 'chef', afterDawn: true });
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
