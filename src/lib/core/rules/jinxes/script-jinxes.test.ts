/**
 * Rules on a custom script's own jinxes (M40, `data/script-jinx-rules.ts`, `rulesForJinx`).
 *
 * A jinx is in effect while both characters are on the script
 * (House Exceptions); a script may write its own jinxes, and the
 * homebrew characters and jinx wording below are invented for these tests. A script's jinx
 * replaces TPI's for its pair, so the app uses only the script's rules for it, and none when
 * the script gives none.
 */
import { describe, expect, it } from 'vitest';
import { findJinx } from '#lib/core/data/index.ts';
import { loadScriptText, scriptToJson, toScript } from '#lib/core/data/script.ts';
import type { Json } from '#lib/core/data/validate.ts';
import { characterLookup, scriptCharacterIds } from '#lib/core/model/characters.ts';
import { castWith, run, type CastGame } from '#lib/core/model/fixtures.test-support.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game } from '#lib/core/model/types.ts';
import type { Command } from '#lib/core/engine/index.ts';
import { testGameData, testGameCharacters } from '#lib/core/testing/game-data.ts';
import { scenario, type Scenario } from '#lib/core/testing/scenario.ts';
import { abilityState } from '#lib/core/rules/abilities/ability.ts';
import { registrations } from '#lib/core/rules/abilities/registration.ts';
import { earlyOnly } from '#lib/core/rules/abilities/becomes.ts';
import { keepsAbilityWhenDead } from '#lib/core/rules/abilities/dead-characters.ts';
import { demonInfo } from '#lib/core/rules/night/evil-info.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { evilInfoNotesLeftOut } from './holder-jinxes.ts';
import { gainedEnd, notShownGiven, survivesCarrierBy } from './jinx-effects.ts';
import { jinxStoppers } from './jinx-ends.ts';
import { answerCauses, nightAnswer } from '#lib/core/rules/night/info/answers.ts';
import { reliability } from '#lib/core/rules/night/info/reliability.ts';
import { nominationsPerDay } from '#lib/core/rules/day/nominations.ts';
import { jinxSafeFrom, protection } from '#lib/core/rules/abilities/protection.ts';
import { uncountedVote, voteWorth } from '#lib/core/rules/day/vote-weights.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import { madAsChoice } from '#lib/core/rules/abilities/mad-as.ts';
import { nightStepAlerts } from '#lib/core/rules/night/night-alerts.ts';
import { type NightAlert } from '#lib/core/rules/night/night-alert.ts';
import { nightKill } from '#lib/core/rules/night/night-kill.ts';
import { reminderTargetMisses } from '#lib/core/rules/reminders/reminder-targets.ts';
import { wakeConditionMet } from '#lib/core/rules/night/wakes-when.ts';
import { dayUseOf } from '#lib/core/rules/day/day-claims.ts';
import { nightKiller } from '#lib/core/rules/night/night-killers.ts';
import {
	barredAbilities,
	createdTooLate,
	givenInstead,
	jinxForbidsBecoming,
	madAsPartners,
	neighbourBecoming,
	ownJinxRules,
	scriptJinxes,
	storytellerGains
} from './jinxes.ts';
import { isExclusiveJinx, rulesForJinx } from './jinx-pairs.ts';

const data = testGameData();

/** A script from its entries, as the import reads it, with its load problems. */
function load(entries: unknown[]) {
	const result = loadScriptText(
		JSON.stringify([{ id: '_meta', name: 'Homebrew' }, ...entries]),
		data
	);
	if (!result.script) throw new Error(JSON.stringify(result.problems));
	const script = toScript(result.script);
	const warnings = result.problems.filter((p) => p.severity !== 'info');
	return { result, script, warnings, characters: characterLookup(data, script) };
}

/** An official character's entry carrying the script's own jinxes for it. */
const official = (id: string, jinxes: Json[]) => ({ id, jinxes });

/** An invented Townsfolk for these tests, with whatever else the test gives it. */
const wickkeeper = (extra: Json = {}) => ({
	id: 'wickkeeper',
	name: 'Wick Keeper',
	team: 'townsfolk',
	ability: 'Each night, choose a player: you learn whether they woke tonight.',
	...extra
});

const DRUNK_WHILE_IN_PLAY = {
	patch: {
		who: 'partner',
		when: ['self-in-play'],
		parts: { impairs: { self: { reason: 'drunk' } } }
	}
};

describe('a script jinx between two official characters', () => {
	const entries = (rules?: Json) => [
		official('deputy', [
			{
				id: 'cardcounter',
				reason: 'While the Deputy is in play, the Card Counter is drunk.',
				...(rules ? { rules } : {})
			}
		]),
		'cardcounter',
		'outlaw',
		'pianoplayer',
		'folkhero',
		'apothecary'
	];

	it('changes what the app does: its partner is drunk while it is in play', () => {
		const { script, warnings } = load(entries(DRUNK_WHILE_IN_PLAY));
		expect(warnings).toEqual([]);
		expect(script.jinxes).toEqual([
			{
				characters: ['deputy', 'cardcounter'],
				reason: 'While the Deputy is in play, the Card Counter is drunk.',
				rules: DRUNK_WHILE_IN_PLAY
			}
		]);
		const cast = castWith({ script });
		const { game, ctx, seats } = cast([
			'cardcounter',
			'deputy',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]);
		const state = abilityState(game, seats[0], ctx.characters);
		expect(state.works).toBe(false);
		expect(state.impairments.map((i) => [i.reason, i.source])).toEqual([
			['drunk', { characterId: 'deputy', seatId: seats[1] }]
		]);
		// No Deputy in play: the Card Counter is sober.
		const without = cast(['cardcounter', 'folkhero', 'outlaw', 'pianoplayer', 'apothecary']);
		expect(abilityState(without.game, without.seats[0], without.ctx.characters).works).toBe(true);
	});

	it('is text only with no rules, and reads the same from either side', () => {
		const { script } = load(entries());
		expect(rulesForJinx(script, 'cardcounter', 'deputy', testGameCharacters())).toBeUndefined();
		expect(rulesForJinx(script, 'deputy', 'cardcounter', testGameCharacters())).toBeUndefined();
		const cast = castWith({ script });
		const { game, ctx, seats } = cast([
			'cardcounter',
			'deputy',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]);
		expect(abilityState(game, seats[0], ctx.characters).works).toBe(true);
	});

	it('is written back out with its rules', () => {
		const { result } = load(entries(DRUNK_WHILE_IN_PLAY));
		const again = load(scriptToJson(result.script!).slice(1));
		expect(again.script.jinxes).toEqual(load(entries(DRUNK_WHILE_IN_PLAY)).script.jinxes);
	});
});

describe('a script that rewords an official jinx', () => {
	// Runaway Heiress#Related_Jinxes: TPI's has the Peeping Tom poison her.
	it('drops the official rules when it gives none', () => {
		const ids = ['runawayheiress', 'outlaw', 'cardcounter', 'pianoplayer', 'folkhero'];
		const reworded = load([
			official('peepingtom', [
				{
					id: 'runawayheiress',
					reason: 'In our games the Peeping Tom and Runaway Heiress get along.'
				}
			]),
			...ids
		]);
		const cast = castWith({ script: reworded.script });
		const { game, ctx, seats } = cast([
			'runawayheiress',
			'peepingtom',
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]);
		expect(abilityState(game, seats[0], ctx.characters).works).toBe(true);
		// The same pair with TPI's own jinx still poisons her.
		const tpi = castWith({ script: load(['peepingtom', ...ids]).script });
		const usual = tpi(['runawayheiress', 'peepingtom', 'outlaw', 'cardcounter', 'pianoplayer']);
		expect(abilityState(usual.game, usual.seats[0], usual.ctx.characters).works).toBe(false);
	});

	// Jinxed Coin#Related_Jinxes: only one may be in play.
	it('no longer forbids both being in play unless its own words or rules say so', () => {
		const entries = (reason: string, rules?: Json) => [
			official('jinxedcoin', [{ id: 'taxidermist', reason, ...(rules ? { rules } : {}) }]),
			'taxidermist',
			'outlaw',
			'cardcounter',
			'pianoplayer',
			'folkhero'
		];
		const free = load(entries('The Jinxed Coin and the Taxidermist ignore each other here.'));
		const [jinx] = scriptJinxes(
			data.jinxes,
			scriptCharacterIds(free.script),
			free.script.jinxes,
			testGameCharacters()
		);
		expect([jinx.source, jinx.exclusive]).toEqual(['script', false]);
		const cast = castWith({ script: free.script });
		const { game, ctx, seats } = cast([
			'taxidermist',
			'outlaw',
			'cardcounter',
			'pianoplayer',
			'jinxedcoin'
		]);
		expect(jinxForbidsBecoming(game, seats[2], 'jinxedcoin', ctx.characters)).toBeUndefined();

		const worded = load(entries('Only one of the Jinxed Coin and the Taxidermist may be in play.'));
		const strict = castWith({ script: worded.script });
		const again = strict(['taxidermist', 'outlaw', 'cardcounter', 'pianoplayer', 'folkhero']);
		const jinxedcoin = run(again.session, again.ctx, {
			type: 'AssignCharacter',
			seatId: again.seats[4],
			characterId: 'jinxedcoin'
		});
		expect(
			jinxForbidsBecoming(jinxedcoin.game, again.seats[2], 'taxidermist', again.ctx.characters)
		).toBe('jinxedcoin');
	});

	it("keeps TPI's rules when the script copies TPI's wording exactly", () => {
		const reason = findJinx(data.jinxes, 'runawayheiress', 'peepingtom')!.reason;
		const { script } = load([
			official('peepingtom', [{ id: 'runawayheiress', reason }]),
			'runawayheiress',
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]);
		expect(script.jinxes).toBeUndefined();
		expect(rulesForJinx(script, 'runawayheiress', 'peepingtom', testGameCharacters())).toEqual({
			patch: { when: ['partner-in-play'], parts: { impairs: { self: { reason: 'poisoned' } } } }
		});
	});
});

describe('a script jinx with rules the app cannot use', () => {
	it('warns at load, still loads, and is text only', () => {
		const { result, script, warnings } = load([
			official('deputy', [
				{
					id: 'cardcounter',
					reason: 'The Deputy makes the Card Counter sleepy.',
					rules: { impairs: { who: 'partner', kind: 'sleepy' } }
				}
			]),
			'cardcounter',
			'outlaw',
			'pianoplayer',
			'folkhero'
		]);
		expect(result.ok).toBe(true);
		expect(warnings).toMatchObject([
			{
				severity: 'warning',
				where: 'Entry 2 (deputy)',
				message: expect.stringContaining('text only')
			}
		]);
		expect(script.jinxes).toEqual([
			{ characters: ['deputy', 'cardcounter'], reason: 'The Deputy makes the Card Counter sleepy.' }
		]);
		const cast = castWith({ script });
		const { game, ctx, seats } = cast([
			'cardcounter',
			'deputy',
			'outlaw',
			'pianoplayer',
			'folkhero'
		]);
		expect(abilityState(game, seats[0], ctx.characters).works).toBe(true);
	});

	it('warns when a verb lacks what it works through on either character', () => {
		// `carriedBy` needs a `carrierIsDemon` token on its subject, which the Card Counter lacks.
		const { warnings, script } = load([
			official('deputy', [
				{
					id: 'cardcounter',
					reason: 'Only a Townsfolk may carry the Card Counter.',
					rules: { carriedBy: { who: 'partner', type: 'townsfolk' } }
				}
			]),
			'cardcounter',
			'outlaw'
		]);
		expect(warnings.map((w) => w.message)).toEqual([
			expect.stringContaining('needs `carrierIsDemon`')
		]);
		expect(script.jinxes?.[0].rules).toBeUndefined();
	});
});

describe("a custom character's jinx", () => {
	const cast = (entries: unknown[]) => {
		const loaded = load(entries);
		const { game, ctx, seats } = castWith({ script: loaded.script })([
			'cardreader',
			'wickkeeper',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]);
		return { ...loaded, works: abilityState(game, seats[0], ctx.characters).works };
	};
	const others = ['cardreader', 'outlaw', 'pianoplayer', 'apothecary'];

	it('works from its jinx entry', () => {
		const { works, warnings } = cast([
			wickkeeper({
				jinxes: [
					{
						id: 'cardreader',
						reason: 'While the Wick Keeper is in play, the Card Reader is drunk.',
						rules: DRUNK_WHILE_IN_PLAY
					}
				]
			}),
			...others
		]);
		expect(warnings).toEqual([]);
		expect(works).toBe(false);
	});

	it("works from its own rules block's jinxes, beside its text", () => {
		const { works, warnings } = cast([
			wickkeeper({
				rules: { jinxes: { cardreader: DRUNK_WHILE_IN_PLAY } },
				jinxes: [{ id: 'cardreader', reason: 'The Card Reader is drunk with us.' }]
			}),
			...others
		]);
		expect(warnings).toEqual([]);
		expect(works).toBe(false);
	});

	it('keeps the character when its own jinx rules are bad, without them', () => {
		const { works, warnings, characters } = cast([
			wickkeeper({ rules: { jinxes: { cardreader: { impairs: 'sleepy' } } } }),
			...others
		]);
		expect(warnings.map((w) => [w.where, w.severity])).toEqual([
			['Entry 2 (wickkeeper)', 'warning']
		]);
		expect(characters.get('wickkeeper')?.name).toBe('Wick Keeper');
		expect(works).toBe(true);
	});
});

describe('the text fallback', () => {
	it('reads "only one of X and Y" as only one in play', () => {
		expect(
			isExclusiveJinx('Only one of the Cattle Rustler and the Wick Keeper may be in play.')
		).toBe(true);
		expect(isExclusiveJinx('The Wick Keeper and the Cattle Rustler may not both be in play.')).toBe(
			true
		);
		expect(isExclusiveJinx('Only 1 jinxed character can be in play.')).toBe(true);
		expect(isExclusiveJinx('Only the Wick Keeper learns this.')).toBe(false);
	});
});

/**
 * The audit's homebrew sentences (ability-parts/jinx-format-audit.md, H1 to H17), each written
 * as a script's own jinx. The Wick Keeper, the Hedge Hexer and the Gloom are invented characters.
 */
describe('homebrew sentences', () => {
	const jinx = (id: string, reason: string, rules: Json) => ({ id, reason, rules });
	const clean = (entries: unknown[]) => {
		const loaded = load(entries);
		expect(loaded.warnings).toEqual([]);
		return loaded;
	};

	it('H1: the Wick Keeper cannot give the Demon the Folk Hero ability', () => {
		const { script, characters } = clean([
			wickkeeper({
				rules: { givesAbility: { to: 'demon', types: ['outsider'] } },
				jinxes: [
					jinx('folkhero', 'The Demon never gets the Folk Hero ability.', {
						cannotCreate: 'givesAbility'
					})
				]
			}),
			'folkhero',
			'outlaw'
		]);
		expect(barredAbilities('wickkeeper', script, characters)).toEqual(['folkhero']);
	});

	it('H2: only one of the Cattle Rustler and the Wick Keeper, from the wording alone', () => {
		const { script } = clean([
			wickkeeper({
				jinxes: [
					{
						id: 'cattlerustler',
						reason: 'Only one of the Cattle Rustler and the Wick Keeper may be in play.'
					}
				]
			}),
			'cattlerustler',
			'outlaw'
		]);
		expect(rulesForJinx(script, 'cattlerustler', 'wickkeeper', testGameCharacters())).toEqual({
			exclusive: true
		});
	});

	it('H3: the Peeping Tom registers as good to the Wick Keeper, only with always', () => {
		const entries = (always: boolean) => [
			wickkeeper({
				jinxes: [
					jinx('peepingtom', 'The Peeping Tom shows as good.', {
						registersTo: { who: 'partner', alignments: ['good'], ...(always ? { always } : {}) }
					})
				]
			}),
			'peepingtom',
			'outlaw',
			'pianoplayer',
			'apothecary'
		];
		const { script } = clean(entries(true));
		const { game, ctx, seats } = castWith({ script })([
			'peepingtom',
			'wickkeeper',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]);
		const spy = (viewer: string) =>
			registrations(game, ctx.characters, viewer).find((r) => r.seatId === seats[0]);
		expect(spy('wickkeeper')?.alignments).toEqual(['good']);
		expect(spy('pianoplayer')?.alignments).toEqual(['evil', 'good']);
		// Without `always` it only adds what the Peeping Tom may already register as: a load warning.
		const plain = load(entries(false));
		expect(plain.warnings.map((w) => w.message)).toEqual([expect.stringContaining('add `always`')]);
	});

	it('H5: while the Wick Keeper lives, the Barkeep has no ability', () => {
		const { script } = clean([
			wickkeeper({
				jinxes: [
					jinx('barkeep', 'A living Wick Keeper takes it.', {
						patch: {
							who: 'partner',
							when: ['self-alive'],
							parts: { impairs: { self: { reason: 'no-ability' } } }
						}
					})
				]
			}),
			'barkeep',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]);
		const { session, ctx, seats } = castWith({ script })([
			'barkeep',
			'wickkeeper',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]);
		expect(abilityState(session.game, seats[0], ctx.characters).works).toBe(false);
		const dead = run(session, ctx, { type: 'SetDead', seatId: seats[1], dead: true });
		expect(abilityState(dead.game, seats[0], ctx.characters).works).toBe(true);
	});

	it('H6: if the Wick Keeper chooses the Outlaw, the Outlaw does not kill tonight', () => {
		const { script } = clean([
			wickkeeper({
				reminders: ['Lit'],
				jinxes: [
					jinx('outlaw', 'A lit Outlaw does not kill.', {
						noKill: { who: 'partner', on: 'chosen', token: 'Lit' }
					})
				]
			}),
			'outlaw',
			'pianoplayer',
			'apothecary',
			'cardcounter'
		]);
		const cast = castWith({ script });
		const lit = (s: string[]): Command => ({
			type: 'AddReminder',
			seatId: s[0],
			reminder: { characterId: 'wickkeeper', label: 'Lit' }
		});
		const players = ['outlaw', 'wickkeeper', 'pianoplayer', 'apothecary', 'cardcounter'];
		const night2 = cast(players, { type: 'NewDay' }, lit);
		expect(nightKill(night2.game, night2.seats[0], 'outlaw', night2.ctx.characters)?.max).toBe(0);
		expect(
			nightStepAlerts(night2.game, 'outlaw', night2.ctx.characters)
				.filter((a) => a.kind === 'no-kill')
				.map((a) => a.source !== 'override' && a.source.characterId)
		).toEqual(['wickkeeper']);
		// Not chosen tonight: the Outlaw kills as usual, and a Lit left from last night doesn't count.
		const free = cast(players, { type: 'NewDay' });
		expect(nightKill(free.game, free.seats[0], 'outlaw', free.ctx.characters)?.max).toBe(1);
		const stale = cast(players, lit, { type: 'NewDay' });
		expect(nightKill(stale.game, stale.seats[0], 'outlaw', stale.ctx.characters)?.max).toBe(1);
	});

	it("warns at load when a kill-stopping token makes the jinx's noKill do nothing", () => {
		const { warnings, script } = load([
			wickkeeper({
				reminders: ['Dimmed'],
				rules: { stopsKilling: { token: 'Dimmed', type: 'demon' } },
				jinxes: [
					jinx('outlaw', 'A dimmed Outlaw does not kill.', {
						noKill: { who: 'partner', on: 'token' }
					})
				]
			}),
			'outlaw'
		]);
		expect(warnings.map((w) => w.message)).toEqual([expect.stringContaining('changes nothing')]);
		// Kept: it loads, and only the author is told.
		expect(script.jinxes?.[0].rules).toEqual({ noKill: { who: 'partner', on: 'token' } });
	});

	it('H10: the Taxidermist cannot create the Wick Keeper after day 3', () => {
		const { script, characters } = clean([
			wickkeeper({
				jinxes: [
					jinx('taxidermist', 'Not after day 3.', {
						cannotCreate: { who: 'partner', via: 'changesCharacter', when: [{ afterDay: 3 }] }
					})
				]
			}),
			'taxidermist',
			'outlaw'
		]);
		const day = { entries: [] } as never;
		expect(createdTooLate({ script, pastDays: [day, day] }, 'taxidermist', characters)).toEqual([]);
		expect(
			createdTooLate({ script, pastDays: [day, day, day] }, 'taxidermist', characters)
		).toEqual(['wickkeeper']);
	});

	it("H13 and H14: rules on an official partner's side, from the custom character's entry", () => {
		const { script, characters } = clean([
			wickkeeper({
				jinxes: [
					jinx('liarking', 'The Wick Keeper learns the truth.', { trueInfo: { who: 'partner' } }),
					jinx('buzzard', 'The Buzzard learns it gained this.', {
						learns: { who: 'partner', what: 'ability' }
					})
				]
			}),
			'liarking',
			'buzzard'
		]);
		expect(ownJinxRules({ script }, 'liarking', 'wickkeeper', characters)).toEqual({
			trueInfo: {}
		});
		expect(ownJinxRules({ script }, 'buzzard', 'wickkeeper', characters)).toEqual({
			learns: { what: 'ability' }
		});
	});

	it('H4, H15, H16, H17: the custom character changes itself or its partner', () => {
		const { script, characters } = clean([
			wickkeeper({ jinxes: [jinx('cardreader', 'Drunk while we play.', DRUNK_WHILE_IN_PLAY)] }),
			{
				id: 'hedgewitch',
				name: 'Hedge Hexer',
				team: 'minion',
				ability: 'Each night*, choose a player and a character they become.',
				rules: { changesCharacter: { types: ['townsfolk', 'outsider', 'minion', 'demon'] } },
				jinxes: [jinx('babyinthebasket', 'Also a Minion.', { alsoBecomes: 'minion' })]
			},
			{
				id: 'gloom',
				name: 'Gloom',
				team: 'demon',
				ability: 'Each night*, choose a player: they die.',
				jinxes: [
					jinx('retiredranger', 'A chosen Retired Ranger acts but lives.', {
						nightChoice: { chooses: 'good', partner: 'acts' }
					}),
					jinx('illusionist', 'No Illusionist ability.', {
						patch: {
							who: 'partner',
							when: ['self-in-play'],
							parts: { impairs: { self: { reason: 'no-ability' } } }
						}
					})
				]
			},
			'cardreader',
			'babyinthebasket',
			'retiredranger',
			'illusionist'
		]);
		const rules = (a: string, b: string) => ownJinxRules({ script }, a, b, characters);
		expect(rules('cardreader', 'wickkeeper')?.patch?.parts.impairs?.self?.reason).toBe('drunk');
		expect(rules('hedgewitch', 'babyinthebasket')?.alsoBecomes).toEqual({ type: 'minion' });
		expect(rules('gloom', 'retiredranger')?.nightChoice).toEqual({
			chooses: 'good',
			partner: 'acts'
		});
		expect(rules('illusionist', 'gloom')?.patch?.parts.impairs?.self?.reason).toBe('no-ability');
	});
});

/**
 * The rest of the homebrew sentences the audit's re-run graded Partly or No (H7, H8, H9, H11,
 * H12, and its own N1 to N5), written with M44's conditions and verbs and checked through what
 * the app does with them. Each jinx is the script's own, so the House Exceptions's rule for it is the
 * script's: the wiki's general rule is that each special rule fits its own pair.
 */
describe('homebrew sentences, stage 4 (M44)', () => {
	const jinx = (id: string, reason: string, rules: Json) => ({ id, reason, rules });
	const clean = (entries: unknown[]) => {
		const loaded = load(entries);
		expect(loaded.warnings).toEqual([]);
		return loaded;
	};
	const gloom = (extra: Json = {}) => ({
		id: 'gloom',
		name: 'Gloom',
		team: 'demon',
		ability: 'Each night*, choose a player: they die.',
		...extra
	});
	const kinds = (alerts: NightAlert[], kind: NightAlert['kind']) =>
		alerts.filter((a) => a.kind === kind);

	it('H7: when the Wick Keeper is executed, the Coroner also learns their true character', () => {
		const { script } = clean([
			wickkeeper({
				jinxes: [
					jinx('coroner', 'The Coroner learns the Wick Keeper too.', {
						learns: { who: 'partner', what: 'character', when: ['self-executed'] }
					})
				]
			}),
			'coroner',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]);
		const cast = castWith({ script });
		const players = ['coroner', 'wickkeeper', 'outlaw', 'pianoplayer', 'apothecary'];
		const executed = cast(players, { type: 'NewDay' }, (s) => ({ type: 'Execute', seatId: s[1] }));
		const alerts = nightStepAlerts(executed.game, 'coroner', executed.ctx.characters);
		expect(kinds(alerts, 'learns-character').map((a) => [a.seatId, a.about, a.partner])).toEqual([
			[executed.seats[0], executed.seats[1], 'wickkeeper']
		]);
		// Someone else executed: nothing more to learn.
		const other = cast(players, { type: 'NewDay' }, (s) => ({ type: 'Execute', seatId: s[3] }));
		expect(
			kinds(nightStepAlerts(other.game, 'coroner', other.ctx.characters), 'learns-character')
		).toEqual([]);
	});

	it('H8: if the Black Lace would poison the Wick Keeper, the Storyteller chooses another player', () => {
		const { script } = clean([
			wickkeeper({
				jinxes: [
					jinx('blacklace', 'The Black Lace poisons someone else.', {
						storytellerChooses: { who: 'partner', what: 'another-player' }
					})
				]
			}),
			'blacklace',
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]);
		const { game, ctx, seats } = castWith({ script })([
			'blacklace',
			'wickkeeper',
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]);
		const poisoned = { characterId: 'blacklace', label: 'Poisoned' };
		expect(reminderTargetMisses(game, poisoned, seats[1], ctx.characters)).toEqual([
			'jinx-redirect'
		]);
		expect(reminderTargetMisses(game, poisoned, seats[3], ctx.characters)).toEqual([]);
		// The Black Lace's Know marks no choice of hers.
		const know = { characterId: 'blacklace', label: 'Know' };
		expect(reminderTargetMisses(game, know, seats[1], ctx.characters)).not.toContain(
			'jinx-redirect'
		);
		expect(
			kinds(nightStepAlerts(game, 'blacklace', ctx.characters), 'storyteller-redirects').map(
				(a) => [a.seatId, a.partner]
			)
		).toEqual([[seats[1], 'wickkeeper']]);
	});

	it('H9: the Wick Keeper cannot choose the Land Boss', () => {
		const { script } = clean([
			wickkeeper({
				reminders: ['Lit'],
				jinxes: [
					jinx('landboss', 'The Wick Keeper never chooses the Land Boss.', { cannotChoose: true })
				]
			}),
			'landboss',
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]);
		const { game, ctx, seats } = castWith({ script })([
			'wickkeeper',
			'landboss',
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]);
		const lit = { characterId: 'wickkeeper', label: 'Lit' };
		expect(reminderTargetMisses(game, lit, seats[1], ctx.characters)).toEqual(['jinx-choice']);
		expect(reminderTargetMisses(game, lit, seats[2], ctx.characters)).toEqual([]);
		expect(
			kinds(nightStepAlerts(game, 'wickkeeper', ctx.characters), 'cannot-choose').map((a) => [
				a.seatId,
				a.partner
			])
		).toEqual([[seats[1], 'landboss']]);
		// The Land Boss's own choices are not limited: the jinx is about the Wick Keeper's.
		expect(kinds(nightStepAlerts(game, 'landboss', ctx.characters), 'cannot-choose')).toEqual([]);
	});

	describe('H11: if the Wick Keeper is executed while the Folk Hero is alive, good wins', () => {
		const entries = [
			wickkeeper({
				jinxes: [
					jinx(
						'folkhero',
						'Executing the Wick Keeper while the Folk Hero lives wins it for good.',
						{
							endsGame: { kind: 'executed', winner: 'good', when: ['partner-alive'] }
						}
					)
				]
			}),
			'folkhero',
			'outlaw',
			'pianoplayer',
			'apothecary'
		];
		const players = ['wickkeeper', 'folkhero', 'outlaw', 'pianoplayer', 'apothecary'];
		const jinxEnd = (game: Game, characters: CharacterLookup) =>
			gameEnds(game, characters)
				.filter((e) => e.jinxedWith === 'folkhero')
				.map((e) => [e.rule, e.winner, e.seats]);
		const execute = (s: string[]): Command => ({ type: 'Execute', seatId: s[0] });
		const saintDies = (s: string[]): Command => ({ type: 'SetDead', seatId: s[1], dead: true });

		it('ends the game for good, with no token and no nomination', () => {
			const { game, ctx, seats } = castWith({ script: clean(entries).script })(
				players,
				{ type: 'NewDay' },
				execute
			);
			expect(jinxEnd(game, ctx.characters)).toEqual([['jinx-executed', 'good', [seats[0]]]]);
		});

		it('checks the Folk Hero alive at the execution, not later', () => {
			const cast = castWith({ script: clean(entries).script });
			const after = cast(players, { type: 'NewDay' }, execute, saintDies);
			expect(jinxEnd(after.game, after.ctx.characters)).toEqual([
				['jinx-executed', 'good', [after.seats[0]]]
			]);
			const before = cast(players, saintDies, { type: 'NewDay' }, execute);
			expect(jinxEnd(before.game, before.ctx.characters)).toEqual([]);
		});
	});

	it('H11b: the same end written as a condition: the Folk Hero executed after the Wick Keeper nominated', () => {
		const entries = [
			wickkeeper({
				jinxes: [
					jinx('folkhero', 'If the Wick Keeper nominates and executes the Folk Hero, good wins.', {
						endsGame: {
							kind: 'condition',
							event: 'executed',
							subject: 'partner',
							nominatedBySelf: true,
							winner: 'good'
						}
					})
				]
			}),
			'folkhero',
			'outlaw',
			'pianoplayer',
			'apothecary'
		];
		const players = ['wickkeeper', 'folkhero', 'outlaw', 'pianoplayer', 'apothecary'];
		const cast = castWith({ script: clean(entries).script });
		const ends = (game: Game, characters: CharacterLookup) =>
			gameEnds(game, characters)
				.filter((e) => e.jinxedWith === 'folkhero')
				.map((e) => [e.rule, e.winner, e.seats]);
		const nominated = cast(
			players,
			{ type: 'NewDay' },
			(s) => ({ type: 'Nominate', nominator: s[0], nominee: s[1] }),
			(s) => ({ type: 'Execute', seatId: s[1] })
		);
		expect(ends(nominated.game, nominated.ctx.characters)).toEqual([
			['jinx-executed', 'good', [nominated.seats[1], nominated.seats[0]]]
		]);
		const other = cast(
			players,
			{ type: 'NewDay' },
			(s) => ({ type: 'Nominate', nominator: s[3], nominee: s[1] }),
			(s) => ({ type: 'Execute', seatId: s[1] })
		);
		expect(ends(other.game, other.ctx.characters)).toEqual([]);
	});

	it('H12: the Wick Keeper and the Saloon Owner alive on the final day with no execution, good wins', () => {
		const { script } = clean([
			wickkeeper({
				jinxes: [
					jinx('saloonowner', 'Good wins on a quiet final day with both alive.', {
						endsGame: { kind: 'day-without-execution', winner: 'good', when: ['final-day'] }
					})
				]
			}),
			'saloonowner',
			'outlaw',
			'pianoplayer',
			'apothecary'
		]);
		const cast = castWith({ script });
		const players = ['wickkeeper', 'saloonowner', 'outlaw', 'pianoplayer', 'apothecary'];
		const dies =
			(i: number) =>
			(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true });
		const jinxEnd = (game: Game, characters: CharacterLookup) =>
			gameEnds(game, characters, { dayEnded: true })
				.filter((e) => e.jinxedWith === 'saloonowner')
				.map((e) => [e.rule, e.winner, e.day]);
		const final = cast(players, dies(3), dies(4), { type: 'NewDay' });
		expect(jinxEnd(final.game, final.ctx.characters)).toEqual([
			['day-without-execution', 'good', 1]
		]);
		// Five alive: not the final day, so no day is guessed.
		const early = cast(players, { type: 'NewDay' });
		expect(jinxEnd(early.game, early.ctx.characters)).toEqual([]);
	});

	it('N1: while the Wick Keeper is dead, the Piano Player is poisoned', () => {
		const { script } = clean([
			wickkeeper({
				jinxes: [
					jinx('pianoplayer', 'A dead Wick Keeper poisons the Piano Player.', {
						patch: {
							who: 'partner',
							when: ['self-dead'],
							parts: { impairs: { self: { reason: 'poisoned' } } }
						}
					})
				]
			}),
			'pianoplayer',
			'outlaw',
			'cardcounter',
			'apothecary'
		]);
		const { session, ctx, seats } = castWith({ script })([
			'pianoplayer',
			'wickkeeper',
			'outlaw',
			'cardcounter',
			'apothecary'
		]);
		expect(abilityState(session.game, seats[0], ctx.characters).works).toBe(true);
		const dead = run(session, ctx, { type: 'SetDead', seatId: seats[1], dead: true });
		const state = abilityState(dead.game, seats[0], ctx.characters);
		expect(state.impairments.map((i) => [i.reason, i.source.characterId])).toEqual([
			['poisoned', 'wickkeeper']
		]);
	});

	it('N2: while the Gloom is in play, the Wick Keeper registers as evil to the Piano Player', () => {
		const entries = [
			wickkeeper({
				jinxes: [
					jinx('pianoplayer', 'With the Gloom about, the Wick Keeper seems evil.', {
						registersTo: { alignments: ['evil'], always: true, when: [{ inPlay: 'gloom' }] }
					})
				]
			}),
			gloom(),
			'pianoplayer',
			'outlaw',
			'cardcounter',
			'apothecary'
		];
		const cast = castWith({ script: clean(entries).script });
		const lamp = (demon: string) => {
			const { game, ctx, seats } = cast([
				'pianoplayer',
				'wickkeeper',
				demon,
				'cardcounter',
				'apothecary'
			]);
			return registrations(game, ctx.characters, 'pianoplayer').find((r) => r.seatId === seats[1]);
		};
		expect(lamp('gloom')?.alignments).toEqual(['evil']);
		expect(lamp('outlaw')).toBeUndefined();
	});

	it('N3: if the Wick Keeper nominates the Gloom and the Gloom is executed, good wins', () => {
		const { script } = clean([
			wickkeeper({
				jinxes: [
					jinx('gloom', 'Good wins if the Wick Keeper puts the Gloom to death.', {
						endsGame: { kind: 'nominated-marked-executed', winner: 'good' }
					})
				]
			}),
			gloom(),
			'pianoplayer',
			'cardcounter',
			'apothecary'
		]);
		const { game, ctx, seats } = castWith({ script })(
			['wickkeeper', 'gloom', 'pianoplayer', 'cardcounter', 'apothecary'],
			{ type: 'NewDay' },
			(s) => ({ type: 'Nominate', nominator: s[0], nominee: s[1] }),
			(s) => ({ type: 'Execute', seatId: s[1] })
		);
		expect(
			gameEnds(game, ctx.characters)
				.filter((e) => e.jinxedWith === 'gloom')
				.map((e) => [e.rule, e.winner, e.seats])
		).toEqual([['nominated-marked-executed', 'good', [seats[1], seats[0]]]]);
	});

	it('N4: on the first night, while the Gloom is alive, the Wick Keeper is drunk', () => {
		const { script } = clean([
			wickkeeper({
				jinxes: [
					jinx('gloom', 'The Wick Keeper is drunk on the first night.', {
						patch: {
							when: [{ night: 1 }, 'partner-alive'],
							parts: { impairs: { self: { reason: 'drunk' } } }
						}
					})
				]
			}),
			gloom(),
			'pianoplayer',
			'cardcounter',
			'apothecary'
		]);
		const cast = castWith({ script });
		const players = ['wickkeeper', 'gloom', 'pianoplayer', 'cardcounter', 'apothecary'];
		const works = (g: CastGame) => abilityState(g.game, g.seats[0], g.ctx.characters).works;
		expect(works(cast(players))).toBe(false);
		expect(works(cast(players, { type: 'NewDay' }))).toBe(true);
		expect(works(cast(players, (s) => ({ type: 'SetDead', seatId: s[1], dead: true })))).toBe(true);
	});

	// N5, "The Gloom cannot kill the Wick Keeper", needed a jinx protection: it is M46's
	// `protects`, tested in stage 5 below.

	it('warns at load when a condition names a character not on the script', () => {
		const { warnings, script } = load([
			wickkeeper({
				jinxes: [
					jinx('pianoplayer', 'With the Railroad Tycoon about, the Piano Player is drunk.', {
						patch: {
							who: 'partner',
							when: [{ inPlay: 'railroadtycoon' }],
							parts: { impairs: { self: { reason: 'drunk' } } }
						}
					})
				]
			}),
			'pianoplayer',
			'outlaw'
		]);
		expect(warnings.map((w) => w.message)).toEqual([expect.stringContaining('not on the script')]);
		expect(script.jinxes?.[0].rules).toBeDefined();
	});
});

/**
 * Stage 5 (M46): the general shapes that replaced the jinx values written for one official
 * pair, and the jinx protection (N5). Each test reuses a shape for another pair, as a script's
 * own jinx, and checks it through what the app does with it. The Wick Keeper, the Gloom and
 * the other characters with no wiki page are invented for these tests.
 */
describe('homebrew sentences, stage 5 (M46)', () => {
	const jinx = (id: string, reason: string, rules: Json) => ({ id, reason, rules });
	const clean = (entries: unknown[]) => {
		const loaded = load(entries);
		expect(loaded.warnings).toEqual([]);
		return loaded;
	};
	const play = (entries: unknown[], players: string[]) =>
		scenario(players, { script: clean(entries).script });
	const gloom = (extra: Json = {}) => ({
		id: 'gloom',
		name: 'Gloom',
		team: 'demon',
		ability: 'Each night*, choose a player: they die.',
		rules: { kills: { by: 'demon' } },
		...extra
	});
	const minion = (id: string, name: string, extra: Json = {}) => ({
		id,
		name,
		team: 'minion',
		ability: 'Each night, choose a player: they feel uneasy.',
		...extra
	});
	const kinds = (alerts: NightAlert[], kind: NightAlert['kind']) =>
		alerts.filter((a) => a.kind === kind);
	/** Seat 0 is the good Assayer, shown `minion`'s token. */
	const alchemistAs = (entries: unknown[], players: string[]) =>
		play(entries, players)
			.do((at) => ({ type: 'SetAlignment', seatId: at.seat(0), alignment: 'good' }))
			.reminder(0, 'assayer', 'Is The Assayer');

	describe('N5: the Gloom cannot kill the Wick Keeper (protects)', () => {
		const entries = (when?: Json[]) => [
			wickkeeper(),
			gloom({
				jinxes: [
					jinx('wickkeeper', 'The Gloom cannot kill the Wick Keeper.', {
						protects: { who: 'partner', by: 'partner', ...(when ? { when } : {}) }
					})
				]
			}),
			'outlaw',
			'pianoplayer',
			'cardcounter',
			'apothecary',
			'deputy'
		];
		const players = ['wickkeeper', 'gloom', 'pianoplayer', 'cardcounter', 'apothecary'];
		const safe = (s: Scenario, killer: string, on = 'wickkeeper') =>
			protection(s.game, s.seat(on), s.characters, 'demon', killer);

		it("keeps the Gloom's kill off the Wick Keeper, and only the Gloom's", () => {
			const s = play(entries(), players);
			expect(safe(s, 'gloom')).toEqual({ characterId: 'wickkeeper' });
			expect(safe(s, 'outlaw')).toBeUndefined();
			expect(safe(s, 'gloom', 'pianoplayer')).toBeUndefined();
			expect(
				kinds(nightStepAlerts(s.newDay().game, 'gloom', s.characters), 'protected').map((a) => [
					a.seatId,
					a.source
				])
			).toEqual([[s.seat('wickkeeper'), { characterId: 'wickkeeper' }]]);
		});

		it("holds whatever the Wick Keeper's ability: a jinx is a rule", () => {
			const s = play(entries(), players).poisoned('wickkeeper');
			expect(safe(s, 'gloom')).toEqual({ characterId: 'wickkeeper' });
		});

		it('holds even when the Gloom’s kill ignores protection', () => {
			const fierce = [
				wickkeeper(),
				gloom({
					rules: { kills: { by: 'demon', ignoresProtection: true } },
					jinxes: [
						jinx('wickkeeper', 'The Gloom cannot kill the Wick Keeper.', {
							protects: { who: 'partner', by: 'partner' }
						})
					]
				}),
				'pianoplayer',
				'cardcounter',
				'apothecary'
			];
			const s = play(fierce, players).newDay();
			expect(
				kinds(nightStepAlerts(s.game, 'gloom', s.characters), 'protected').map((a) => [
					a.seatId,
					a.source
				])
			).toEqual([[s.seat('wickkeeper'), { characterId: 'wickkeeper' }]]);
			expect(jinxSafeFrom(s.game, s.seat('wickkeeper'), s.characters, 'demon', 'gloom')).toEqual({
				characterId: 'wickkeeper'
			});
			expect(
				jinxSafeFrom(s.game, s.seat('pianoplayer'), s.characters, 'demon', 'gloom')
			).toBeUndefined();
		});

		it('holds only while its condition does', () => {
			const withChef = play(entries([{ inPlay: 'cardcounter' }]), players);
			expect(safe(withChef, 'gloom')).toEqual({ characterId: 'wickkeeper' });
			const without = play(entries([{ inPlay: 'cardcounter' }]), [
				'wickkeeper',
				'gloom',
				'pianoplayer',
				'deputy',
				'apothecary'
			]);
			expect(safe(without, 'gloom')).toBeUndefined();
		});
	});

	it('abnormalCounts self-caused: the Abacus counts the Drunk’s own false info', () => {
		const abacus = (jinxes: Json[]) => ({
			id: 'abacus',
			name: 'Abacus',
			team: 'townsfolk',
			ability: 'Each night*, learn how many abilities misfired today.',
			reminders: ['Abnormal'],
			rules: {
				answers: { question: 'abnormal-abilities', token: 'Abnormal' },
				reminderTargets: { Abnormal: { seat: 'any', note: 'A player whose ability misfired.' } }
			},
			jinxes
		});
		const count = (jinxes: Json[]) => {
			const s = play(
				[abacus(jinxes), 'impostor', 'cardcounter', 'outlaw', 'pianoplayer', 'deputy'],
				['abacus', 'cardcounter', 'outlaw', 'pianoplayer', 'deputy']
			)
				.drunk('cardcounter')
				.newDay()
				.do((at) => ({
					type: 'RecordNightInfo',
					seatId: at.seat('cardcounter'),
					characterId: 'cardcounter',
					text: 'Shown 2',
					abnormal: answerCauses(
						reliability(at.game, at.seat('cardcounter'), 'cardcounter', at.characters)
					)
				}));
			return nightAnswer(s.game, s.seat('abacus'), 'abacus', s.characters);
		};
		const counts = jinx('impostor', 'The Abacus counts the Drunk.', {
			abnormalCounts: { counts: 'self-caused' }
		});
		expect(count([counts])).toMatchObject({ kind: 'number', value: 1 });
		expect(count([])).toMatchObject({ kind: 'number', value: 0 });
	});

	describe('endsGame night-instead: the executed Gloom’s night decides instead of an extra day', () => {
		const entries = (rules?: Json) => [
			official('silentpartner', rules ? [jinx('gloom', 'The executed Gloom chooses.', rules)] : []),
			gloom(),
			'cardcounter',
			'pianoplayer',
			'deputy',
			'sheriff'
		];
		const players = ['gloom', 'silentpartner', 'cardcounter', 'pianoplayer', 'deputy', 'sheriff'];
		const holds = (rules?: Json) => {
			const s = play(entries(rules), players).execute('gloom');
			return gameEnds(s.game, s.characters).find((e) => e.rule === 'demon-dead')?.holds;
		};

		it('is a night hold, its chooser the Gloom or the Silent Partner', () => {
			const night = (chooser: string) => ({ endsGame: { kind: 'night-instead', chooser } });
			expect(holds(night('partner'))).toMatchObject([{ rule: 'jinx-night', characterId: 'gloom' }]);
			expect(holds(night('self'))).toMatchObject([
				{ rule: 'jinx-night', characterId: 'silentpartner' }
			]);
			expect(holds()).toMatchObject([{ rule: 'extra-day', characterId: 'silentpartner' }]);
		});
	});

	it('endsGame ability-stopped: the Wick Keeper may stop the Gloom; one Gloom alive, good wins', () => {
		const entries = [
			gloom({
				jinxes: [
					jinx('wickkeeper', 'The Wick Keeper may stop the Gloom.', {
						endsGame: { kind: 'ability-stopped', winner: 'good', alive: 1 }
					})
				]
			}),
			wickkeeper(),
			'cardcounter',
			'pianoplayer',
			'apothecary'
		];
		const s = play(entries, [
			'gloom',
			'wickkeeper',
			'cardcounter',
			'pianoplayer',
			'apothecary'
		]).newDay();
		expect(jinxStoppers(s.game, 'gloom', s.characters)).toEqual([
			{ partner: 'wickkeeper', seatId: s.seat('wickkeeper'), stopped: false }
		]);
		const stopped = s.do((at) => ({
			type: 'UseAbility',
			seatId: at.seat('wickkeeper'),
			characterId: 'wickkeeper',
			stops: 'gloom'
		}));
		expect(
			gameEnds(stopped.game, stopped.characters)
				.filter((e) => e.jinxedWith === 'wickkeeper')
				.map((e) => [e.rule, e.winner])
		).toEqual([['partner-stops', 'good']]);
		// A dead Gloom has no ability left to stop.
		expect(jinxStoppers(s.dies('gloom').game, 'gloom', s.characters)).toEqual([]);
	});

	describe('an Assayer with a Minion ability other than the official pairs', () => {
		const dynamiter = minion('dynamiter', 'Dynamiter', {
			rules: { givesAbility: { to: 'demon', types: ['outsider'] } }
		});
		const entries = [
			official('assayer', [
				jinx('apothecary', 'An Assayer-Apothecary gets no bluffs; dying, evil wins.', {
					endsGame: { kind: 'gained-end', end: 'dead-without-demon', winner: 'evil' },
					notShown: { what: 'bluffs' }
				}),
				jinx('dynamiter', 'An Assayer-Dynamiter does not learn the ability given.', {
					notShown: { what: 'given-ability' }
				})
			]),
			dynamiter,
			'apothecary',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'outlaw'
		];
		const others = ['cardcounter', 'pianoplayer', 'deputy', 'outlaw'];

		it('endsGame gained-end: the Assayer-Apothecary has the dead-without-demon end for evil', () => {
			const s = alchemistAs(entries, ['apothecary', ...others]);
			expect(gainedEnd(s.game, s.seat(0), s.characters)).toEqual({
				partner: 'apothecary',
				winner: 'evil'
			});
			const real = play(entries, ['apothecary', ...others]);
			expect(gainedEnd(real.game, real.seat(0), real.characters)).toBeUndefined();
		});

		it('notShown bluffs: the Assayer-Apothecary is left out of the bluffs', () => {
			const s = alchemistAs(entries, ['apothecary', ...others]);
			expect(evilInfoNotesLeftOut(s.game, s.characters)).toContain('apothecary');
			const real = play(entries, ['apothecary', ...others]);
			expect(evilInfoNotesLeftOut(real.game, real.characters)).not.toContain('apothecary');
		});

		it('notShown given-ability: the Assayer-Dynamiter is not shown the ability given', () => {
			const s = alchemistAs(entries, ['dynamiter', ...others]);
			expect(notShownGiven(s.game, s.characters)).toEqual([
				{ seatId: s.seat(0), owner: 'assayer', partner: 'dynamiter' }
			]);
			const real = play(entries, ['dynamiter', ...others]);
			expect(notShownGiven(real.game, real.characters)).toEqual([]);
		});
	});

	it('notShown partner-seat: while the Wick Keeper lives, the Demon is not shown the Patsy', () => {
		const entries = [
			wickkeeper({
				jinxes: [
					jinx('patsy', 'The Demon does not learn which neighbour is the Patsy.', {
						notShown: { what: 'partner-seat', when: ['self-alive'] }
					})
				]
			}),
			'patsy',
			'cardcounter',
			'outlaw',
			'pianoplayer',
			'deputy'
		];
		// Seat 0 the Patsy (as the Card Counter), seat 1 the Outlaw.
		const s = play(entries, ['cardcounter', 'outlaw', 'wickkeeper', 'pianoplayer', 'deputy'])
			.do((at) => ({ type: 'SetAlignment', seatId: at.seat(0), alignment: 'evil' }))
			.reminder(0, 'patsy', 'Is The Patsy');
		expect(demonInfo(s.game, s.characters).neighbourHidden).toEqual({
			seats: [s.seat(0)],
			partner: 'patsy',
			hiddenBy: 'wickkeeper'
		});
		const dead = s.dies('wickkeeper');
		expect(demonInfo(dead.game, dead.characters).neighbourHidden).toBeUndefined();
	});

	describe('storytellerChooses own-execution: the riot with the Doubter', () => {
		const doubter = {
			id: 'doubter',
			name: 'Doubter',
			team: 'townsfolk',
			ability: 'The Storyteller may bend any rule; putting them to death wins it for good.',
			rules: {
				gameEnd: { ends: [{ kind: 'storyteller-executed', winner: 'good' }] }
			}
		};
		const entries = (jinxes: Json[]) => [
			official('stampede', jinxes),
			doubter,
			'cardcounter',
			'pianoplayer',
			'deputy',
			'sheriff'
		];
		const nominated = (jinxes: Json[]) => {
			const s = play(entries(jinxes), [
				'cardcounter',
				'stampede',
				'stampede',
				'pianoplayer',
				'deputy',
				'sheriff'
			])
				.newDay()
				.newDay()
				.reminder(1, 'stampede', 'Day 3')
				.do((at) => ({ type: 'NominateStoryteller', nominator: at.seat('cardcounter') }));
			return nominationsPerDay(s.game, s.seat('cardcounter'), s.characters);
		};

		it('lets the nominator nominate again when the Storyteller is not executed', () => {
			const vote = jinx('doubter', 'During the riot, a nominated Storyteller is voted on.', {
				storytellerChooses: { what: 'own-execution' }
			});
			expect(nominated([vote])).toBe(2);
			expect(nominated([])).toBe(1);
		});

		it('needs the jinx partner to be the one that lets the Storyteller be executed (M58)', () => {
			const vote = jinx('cardcounter', 'During the riot, a nominated Storyteller is voted on.', {
				storytellerChooses: { what: 'own-execution' }
			});
			expect(nominated([vote])).toBe(1);
		});
	});

	it('storytellerHas changed: when the Tinkerer changes the living Apothecary, the Storyteller has it', () => {
		const tinkerer = {
			id: 'tinkerer',
			name: 'Tinkerer',
			team: 'townsfolk',
			ability: 'Once per game, at night, swap an evil player for another evil character.',
			reminders: ['No Ability'],
			rules: {
				changesCharacter: { types: ['minion', 'demon'], sameType: true, spent: 'No Ability' }
			},
			jinxes: [
				jinx('apothecary', 'The Storyteller has the Apothecary ability the Tinkerer removes.', {
					storytellerHas: { who: 'partner', once: 'changed' }
				})
			]
		};
		const s = play(
			[tinkerer, 'apothecary', 'cardcounter', 'pianoplayer', 'outlaw'],
			['tinkerer', 'apothecary', 'cardcounter', 'pianoplayer', 'outlaw']
		);
		expect(storytellerGains(s.game, s.seat('apothecary'), 'tinkerer', s.characters)).toBe(
			'apothecary'
		);
		expect(
			storytellerGains(s.game, s.seat('cardcounter'), 'tinkerer', s.characters)
		).toBeUndefined();
		const dead = s.dies('apothecary');
		expect(
			storytellerGains(dead.game, dead.seat('apothecary'), 'tinkerer', dead.characters)
		).toBeUndefined();
	});

	it('storytellerChooses via carrierIsDemon: while the Wick Keeper lives, the Storyteller picks the babysitter', () => {
		const entries = [
			official('babyinthebasket', [
				jinx('wickkeeper', 'While the Wick Keeper lives, the Storyteller picks the babysitter.', {
					storytellerChooses: { what: 'player', via: 'carrierIsDemon', when: ['partner-alive'] }
				})
			]),
			wickkeeper(),
			'apothecary',
			'blacklace',
			'cardcounter',
			'pianoplayer'
		];
		const s = play(entries, [
			'wickkeeper',
			'apothecary',
			'blacklace',
			'cardcounter',
			'pianoplayer'
		]);
		const chooses = (at: Scenario) =>
			kinds(nightStepAlerts(at.game, 'babyinthebasket', at.characters), 'storyteller-chooses');
		expect(chooses(s)).toEqual([
			expect.objectContaining({
				seatId: s.seat('wickkeeper'),
				partner: 'wickkeeper',
				carrier: true
			})
		]);
		expect(chooses(s.dies('wickkeeper'))).toEqual([]);
	});

	it('wakes one-by-one: while the Wick Keeper lives, The Posse wake one at a time', () => {
		const entries = [
			official('theposse', [
				jinx('wickkeeper', 'While the Wick Keeper lives, The Posse wake one at a time.', {
					wakes: { how: 'one-by-one', when: ['partner-alive'] }
				})
			]),
			wickkeeper(),
			'cardcounter',
			'pianoplayer'
		];
		const s = play(entries, [
			'theposse',
			'theposse',
			'theposse',
			'wickkeeper',
			'cardcounter',
			'pianoplayer'
		]);
		const oneByOne = (at: Scenario) =>
			kinds(nightStepAlerts(at.game, 'theposse', at.characters), 'wakes-one-by-one');
		const [alert] = oneByOne(s);
		expect(alert).toMatchObject({
			seatId: s.seat('wickkeeper'),
			source: { characterId: 'theposse' },
			partner: 'wickkeeper'
		});
		// No token to carry: the alert is not a babysitter's.
		expect(alert.carrier).toBeUndefined();
		expect(oneByOne(s.dies('wickkeeper'))).toEqual([]);
	});

	it('changesCharacter token: the Rainmaker may summon the Gloom on Night 2', () => {
		const entries = [
			official('rainmaker', [
				jinx('gloom', 'The Rainmaker may summon the Gloom a night early.', {
					changesCharacter: { token: 'Night 2' }
				})
			]),
			gloom(),
			'cardcounter',
			'pianoplayer',
			'deputy',
			'apothecary'
		];
		const s = play(entries, ['rainmaker', 'cardcounter', 'pianoplayer', 'deputy', 'apothecary']);
		const early = (at: Scenario) => earlyOnly(at.game, 'rainmaker', at.characters);
		expect(early(s.reminder('rainmaker', 'rainmaker', 'Night 2'))).toEqual(['gloom']);
		expect(early(s.reminder('rainmaker', 'rainmaker', 'Night 3'))).toBeUndefined();
	});

	it('givenInstead becomes: a type up to a count, or the Demon’s good neighbour', () => {
		const { script, characters } = clean([
			official('quack', [
				jinx('hedgewitch', 'Up to three players become Townsfolk instead.', {
					givenInstead: { instead: 'becomes', type: 'townsfolk', upTo: 3 }
				}),
				jinx('hexer', 'One of the Demon’s good neighbours becomes the Hexer instead.', {
					givenInstead: { instead: 'becomes', where: 'demon-good-neighbour' }
				}),
				jinx('apothecary', 'A Minion gains the Apothecary ability instead.', {
					givenInstead: 'a-minion'
				})
			]),
			minion('hedgewitch', 'Hedge Hexer'),
			'hexer',
			'apothecary',
			'cardcounter',
			'outlaw'
		]);
		expect(givenInstead('quack', 'hedgewitch', script, characters)).toEqual({
			instead: 'becomes',
			type: 'townsfolk',
			upTo: 3
		});
		expect(givenInstead('quack', 'hexer', script, characters)).toEqual({
			instead: 'becomes',
			where: 'demon-good-neighbour'
		});
		expect(givenInstead('quack', 'apothecary', script, characters)).toEqual({
			instead: 'a-minion'
		});
		expect(givenInstead('quack', 'cardcounter', script, characters)).toBeUndefined();
	});

	it('alsoBecomes neighbour: a summoned Gloom neighbours an Outsider, and the other neighbour becomes one', () => {
		const entries = [
			official('rainmaker', [
				jinx('gloom', 'A summoned Gloom sits by an Outsider; its other neighbour becomes one.', {
					alsoBecomes: { type: 'outsider', players: 'neighbours' }
				})
			]),
			gloom(),
			'apothecary',
			'cardcounter',
			'pianoplayer',
			'folkhero',
			'deputy'
		];
		// Seated in a circle: the Rainmaker, Apothecary, Card Counter, Piano Player, Folk Hero and Deputy.
		const s = play(entries, [
			'rainmaker',
			'apothecary',
			'cardcounter',
			'pianoplayer',
			'folkhero',
			'deputy'
		]);
		const near = (seat: string) =>
			neighbourBecoming(s.game, 'rainmaker', 'gloom', s.seat(seat), s.characters);
		expect(near('pianoplayer')).toEqual({
			type: 'outsider',
			fits: true,
			becomes: s.seat('cardcounter')
		});
		expect(near('apothecary')).toEqual({ type: 'outsider', fits: false });
		expect(
			neighbourBecoming(s.game, 'rainmaker', 'outlaw', s.seat('pianoplayer'), s.characters)
		).toBe(undefined);
	});

	it('learns good-players: with the Wick Keeper in play, the Gloom learns the good players but it', () => {
		const entries = [
			gloom({
				jinxes: [
					jinx('wickkeeper', 'The Gloom learns who is good, but not the Wick Keeper.', {
						learns: { what: 'good-players', when: ['partner-in-play'] }
					})
				]
			}),
			wickkeeper(),
			'cardcounter',
			'pianoplayer',
			'apothecary',
			'deputy'
		];
		const s = play(entries, ['gloom', 'apothecary', 'wickkeeper', 'cardcounter', 'pianoplayer']);
		expect(demonInfo(s.game, s.characters).goodShown).toEqual({
			seats: [s.seat('cardcounter'), s.seat('pianoplayer')],
			hiddenBy: 'wickkeeper'
		});
		const without = play(entries, ['gloom', 'apothecary', 'deputy', 'cardcounter', 'pianoplayer']);
		expect(demonInfo(without.game, without.characters).goodShown).toBeUndefined();
	});

	it('noKill killer demon: after the Wick Keeper nominates the executed Card Counter, the Demon does not kill', () => {
		const entries = [
			wickkeeper({
				jinxes: [
					jinx(
						'cardcounter',
						'If the Wick Keeper puts the Card Counter to death, the Demon rests tonight.',
						{
							noKill: {
								killer: 'demon',
								when: ['nominated-partner', 'partner-executed', 'partner-dead']
							}
						}
					)
				]
			}),
			'cardcounter',
			'outlaw',
			'pianoplayer',
			'deputy'
		];
		const s = play(entries, ['outlaw', 'wickkeeper', 'cardcounter', 'pianoplayer', 'deputy']);
		const noKill = (at: Scenario) =>
			kinds(nightStepAlerts(at.game, 'outlaw', at.characters), 'no-kill').map((a) => [
				a.seatId,
				a.source
			]);
		const executed = s.nominate('wickkeeper', 'cardcounter').execute('cardcounter');
		expect(noKill(executed)).toEqual([
			[s.seat('outlaw'), { characterId: 'wickkeeper', seatId: s.seat('wickkeeper') }]
		]);
		expect(noKill(s.nominate('pianoplayer', 'cardcounter').execute('cardcounter'))).toEqual([]);
	});

	it('voter countsOnlyWith: the Valet’s vote counts only with their master’s, in eyes-closed voting', () => {
		const valet = (jinxes: Json[]) => ({
			id: 'valet',
			name: 'Valet',
			team: 'outsider',
			ability: 'Each night, choose a player to serve: you vote only when they vote.',
			reminders: ['Master'],
			rules: {
				voter: { onlyWith: 'Master' },
				reminderTargets: { Master: { seat: 'other', note: 'The player the Valet serves.' } }
			},
			jinxes
		});
		const uncounted = (jinxes: Json[]) => {
			const s = play(
				[valet(jinxes), 'ballotburner', 'cardcounter', 'pianoplayer', 'deputy', 'outlaw'],
				['valet', 'ballotburner', 'cardcounter', 'pianoplayer', 'deputy', 'outlaw']
			)
				.reminder('deputy', 'valet', 'Master')
				.nominate('cardcounter', 'outlaw');
			return uncountedVote(s.game, 'valet', s.characters);
		};
		const counts = jinx(
			'ballotburner',
			'In eyes-closed voting the Valet’s vote counts only with their master’s.',
			{
				voter: { countsOnlyWith: true }
			}
		);
		expect(uncounted([counts])).toBe('ballotburner');
		expect(uncounted([])).toBeUndefined();
	});

	it('survives carrier-executed: while the Wick Keeper lives, the Blood Brother outlives its executed host', () => {
		const entries = [
			official('bloodbrother', [
				jinx(
					'wickkeeper',
					'With the Wick Keeper alive, the Blood Brother lives on when its host is executed.',
					{
						survives: { on: 'carrier-executed', when: ['partner-alive'] }
					}
				)
			]),
			wickkeeper(),
			'cardcounter',
			'pianoplayer',
			'deputy'
		];
		const s = play(entries, [
			'bloodbrother',
			'wickkeeper',
			'cardcounter',
			'pianoplayer',
			'deputy'
		]).reminder('cardcounter', 'bloodbrother', 'Poisoned');
		const survives = (at: Scenario) =>
			survivesCarrierBy(at.game, at.seat('bloodbrother'), at.characters);
		expect(survives(s.execute('cardcounter'))).toBe('wickkeeper');
		expect(survives(s.dies('cardcounter', 'bloodbrother'))).toBeUndefined();
		expect(survives(s.dies('wickkeeper').execute('cardcounter'))).toBeUndefined();
	});

	it('keepsAbility afterDeath: a Apothecary the Bone Rancher killed keeps it after the Bone Rancher dies', () => {
		const entries = (jinxes: Json[]) => [
			official('bonerancher', jinxes),
			'apothecary',
			'cardcounter',
			'pianoplayer',
			'deputy'
		];
		const keeps = (jinxes: Json[]) => {
			const s = play(entries(jinxes), [
				'bonerancher',
				'apothecary',
				'cardcounter',
				'pianoplayer',
				'deputy'
			])
				.dies('apothecary', 'bonerancher')
				.reminder('apothecary', 'bonerancher', 'Has Ability')
				.execute('bonerancher');
			return keepsAbilityWhenDead(s.game, s.seat('apothecary'), s.characters);
		};
		const kept = jinx(
			'apothecary',
			'A Apothecary with their ability keeps it if the Bone Rancher dies.',
			{
				keepsAbility: { who: 'partner', afterDeath: true }
			}
		);
		expect(keeps([kept])).toBe(true);
		expect(keeps([])).toBe(false);
	});
});

// M61: a jinx `patch` lays parts of a rules block over the character's own while it holds.
describe('a script jinx that patches its character’s rules', () => {
	const PATCH = {
		patch: {
			parts: { voteWeight: { self: true, weight: 2 } },
			when: ['partner-alive']
		}
	};
	const entries = (rules: Json = PATCH) => [
		wickkeeper({
			jinxes: [
				{ id: 'outlaw', reason: 'While the Outlaw lives, the Wick Keeper votes twice.', rules }
			]
		}),
		'outlaw',
		'cardcounter',
		'pianoplayer',
		'apothecary'
	];

	it('counts the Wick Keeper’s vote twice while the Outlaw lives, and once after', () => {
		const { script, warnings, characters } = load(entries());
		expect(warnings).toEqual([]);
		const cast = castWith({ script, characters });
		const { game, seats } = cast([
			'wickkeeper',
			'outlaw',
			'cardcounter',
			'pianoplayer',
			'apothecary'
		]);
		expect(rulesFor(game, 'wickkeeper', characters)?.voteWeight).toEqual({
			self: true,
			weight: 2
		});
		expect(voteWorth(game, seats[0], characters)).toBe(2);
		const after = cast(
			['wickkeeper', 'outlaw', 'cardcounter', 'pianoplayer', 'apothecary'],
			(s): Command => ({
				type: 'SetDead',
				seatId: s[1],
				dead: true
			})
		);
		expect(voteWorth(after.game, after.seats[0], characters)).toBe(1);
	});

	// Refactor review D1: every game reader reads rules through rulesFor, so a patch reaches
	// readers that once read the plain block (the day ability, the night kill).
	it('reaches every game reader, such as the day ability and the night kill', () => {
		const rules = {
			patch: {
				parts: { dayUse: { who: 'chosen', kills: true }, kills: { by: 'other' } },
				when: ['partner-alive']
			}
		};
		const { script, warnings, characters } = load(entries(rules));
		expect(warnings).toEqual([]);
		const { game } = castWith({ script, characters })([
			'wickkeeper',
			'outlaw',
			'cardcounter',
			'pianoplayer',
			'apothecary'
		]);
		expect(dayUseOf(game, 'wickkeeper', characters)).toEqual({ who: 'chosen', kills: true });
		expect(nightKiller(game, 'wickkeeper', characters)?.by).toBe('other');
	});

	it('rejects a patch part its reader rejects, or jinxes inside a patch', () => {
		const bad = load(entries({ patch: { parts: { voteWeight: { weight: 1 }, jinxes: {} } } }));
		expect(bad.warnings.map((w) => w.message).join(' ')).toMatch(/patch/);
	});
});

// M61c: a patch of the part `madAs`.
describe('a script jinx that patches the Stage Manager’s madAs', () => {
	const MAD_AS = { token: 'Bluffing', mad: 'carrier', choose: ['townsfolk', 'outsider'] };
	const entries = (rules: Json) => [
		official('stagemanager', [
			{
				id: 'railroadtycoon',
				reason: 'The Stage Manager may make a player mad as the Railroad Tycoon.',
				rules
			}
		]),
		'railroadtycoon',
		'cardcounter',
		'pianoplayer',
		'outlaw'
	];

	it('lets the Stage Manager choose the Railroad Tycoon', () => {
		const rules = { patch: { parts: { madAs: { ...MAD_AS, characters: ['railroadtycoon'] } } } };
		const { script, warnings, characters } = load(entries(rules));
		expect(warnings).toEqual([]);
		const cast = castWith({ script, characters });
		const { game } = cast(['stagemanager', 'cardcounter', 'pianoplayer', 'outlaw']);
		expect(madAsPartners(game, 'stagemanager', characters)).toEqual(['railroadtycoon']);
		expect(madAsChoice(game, 'stagemanager', characters)?.partners).toEqual(['railroadtycoon']);
	});
});

// M61d: `wakesWhen.deadAtLeast`, and a patch of it.
describe('a custom character that wakes once enough players are dead', () => {
	const dies =
		(n: number) =>
		(s: string[]): Command => ({ type: 'SetDead', seatId: s[n], dead: true });
	const ids = ['wickkeeper', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'];

	it('wakes once its own dead count is met', () => {
		const { script, warnings, characters } = load([
			wickkeeper({ rules: { wakesWhen: { deadAtLeast: 2 } } }),
			'cardcounter',
			'pianoplayer',
			'outlaw',
			'apothecary'
		]);
		expect(warnings).toEqual([]);
		const cast = castWith({ script, characters });
		const one = cast(ids, dies(1));
		expect(wakeConditionMet(one.game, 'wickkeeper', one.seats[0], characters, new Set())).toBe(
			false
		);
		const two = cast(ids, dies(1), dies(2));
		expect(wakeConditionMet(two.game, 'wickkeeper', two.seats[0], characters, new Set())).toBe(
			true
		);
	});

	it('wakes on one death while its jinx partner is in play, by a patch', () => {
		const own = { wakesWhen: { deadAtLeastLiving: true } };
		const rules = {
			patch: {
				when: ['partner-in-play'],
				parts: { wakesWhen: { deadAtLeastLiving: true, deadAtLeast: 1 } }
			}
		};
		const { script, warnings, characters } = load([
			wickkeeper({
				rules: own,
				jinxes: [
					{
						id: 'outlaw',
						reason: 'With the Outlaw in play, one death wakes the Wick Keeper.',
						rules
					}
				]
			}),
			'cardcounter',
			'pianoplayer',
			'outlaw',
			'apothecary'
		]);
		expect(warnings).toEqual([]);
		const cast = castWith({ script, characters });
		const one = cast(ids, dies(1));
		expect(wakeConditionMet(one.game, 'wickkeeper', one.seats[0], characters, new Set())).toBe(
			true
		);
		const noImp = cast(
			['wickkeeper', 'cardcounter', 'pianoplayer', 'apothecary', 'folkhero'],
			dies(1)
		);
		expect(wakeConditionMet(noImp.game, 'wickkeeper', noImp.seats[0], characters, new Set())).toBe(
			false
		);
	});
});
