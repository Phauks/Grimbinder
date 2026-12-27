/**
 * Jinxes on a script. House Exceptions
 */
import { describe, expect, it } from 'vitest';
import {
	testGameCharacters,
	testGameData,
	testGameRules,
	testGameScript
} from '#lib/core/testing/game-data.ts';
import { rulesOf } from '#lib/core/data/rules-of.ts';
import {
	activeJinxes,
	barredAbilities,
	givenInstead,
	jinxedPartners,
	jinxIsExclusive,
	jinxesOnStep,
	jinxSetupWarnings,
	jinxedWith,
	ownJinxes,
	ownJinxRules,
	registeredTo,
	scriptJinxes
} from './jinxes.ts';
import { isExclusiveJinx, jinxRulesBetween } from './jinx-pairs.ts';
import { readJinxRules } from '#lib/core/data/jinx-read.ts';
import { presetJinxEnd, type JinxEnd } from '#lib/core/data/jinx-rules.ts';
import { jinxPartnerIssues } from '#lib/core/data/jinx-needs.ts';
import { Issues, type Json } from '#lib/core/data/validate.ts';
import type { Script } from '#lib/core/data/index.ts';

const data = testGameData();
const name = (id: string) => data.byId.get(id)?.name ?? id;

describe('scriptJinxes', () => {
	it('finds no jinxes on the first three scripts', () => {
		for (const id of ['first-round', 'bad-blood', 'loose-talk'] as const) {
			const ids = testGameScript(id).characters.map((c) => c.id);
			expect(scriptJinxes(data.jinxes, ids, undefined, testGameCharacters()), id).toEqual([]);
		}
	});

	// Peeping Tom#Related_Jinxes
	it('lists every jinx between characters on the script, in either order', () => {
		const jinxes = scriptJinxes(
			data.jinxes,
			['peepingtom', 'illusionist', 'cardcounter', 'jinxedcoin', 'railroadtycoon'],
			undefined,
			testGameCharacters()
		);
		expect(jinxes.map((j) => [...j.characters].sort().join('+'))).toEqual(
			expect.arrayContaining([
				'illusionist+peepingtom',
				'jinxedcoin+peepingtom',
				'jinxedcoin+railroadtycoon'
			])
		);
		expect(jinxes.every((j) => j.source === 'official')).toBe(true);
	});

	it('lets a homebrew jinx replace the official one for the same pair', () => {
		const jinxes = scriptJinxes(
			data.jinxes,
			['peepingtom', 'illusionist', 'custom'],
			[
				{ characters: ['illusionist', 'peepingtom'], reason: 'House rule.' },
				{ characters: ['custom', 'peepingtom'], reason: 'Homebrew.' },
				{ characters: ['custom', 'outlaw'], reason: 'Outlaw is not on the script.' }
			],
			testGameCharacters()
		);
		expect(jinxes.map((j) => [j.source, j.reason])).toEqual([
			['script', 'House rule.'],
			['script', 'Homebrew.']
		]);
	});
});

describe('exclusive jinxes', () => {
	// Jinxed Coin#Related_Jinxes
	it('recognises "only 1 jinxed character can be in play"', () => {
		const exclusive = data.jinxes.all.filter((j) => isExclusiveJinx(j.reason));
		expect(exclusive.map((j) => [...j.characters].sort().join('+')).sort()).toEqual([
			'blacklace+jinxedcoin',
			'bloodbrother+jinxedcoin',
			'cattlerustler+jinxedcoin',
			'jinxedcoin+peepingtom',
			'jinxedcoin+railroadtycoon',
			'jinxedcoin+taxidermist'
		]);
	});

	it('warns only when both are in play', () => {
		const jinxes = scriptJinxes(
			data.jinxes,
			['jinxedcoin', 'railroadtycoon', 'peepingtom', 'illusionist'],
			undefined,
			testGameCharacters()
		);
		expect(jinxSetupWarnings(jinxes, ['jinxedcoin', 'cardcounter'], name)).toEqual([]);
		const warnings = jinxSetupWarnings(
			jinxes,
			['jinxedcoin', 'railroadtycoon', 'illusionist', 'peepingtom'],
			name
		);
		expect(warnings.map((w) => w.message).sort()).toEqual([
			'Jinxed Coin and Peeping Tom are jinxed: only one of them can be in play.',
			'Jinxed Coin and Railroad Tycoon are jinxed: only one of them can be in play.'
		]);
		expect(activeJinxes(jinxes, ['peepingtom', 'illusionist']).map((j) => j.characters)).toEqual([
			['illusionist', 'peepingtom']
		]);
	});
});

describe('jinx rules data', () => {
	const official = new Set(data.jinxes.all.map((j) => [...j.characters].sort().join('+')));

	it('names only pairs TPI jinxes', () => {
		for (const character of data.characters) {
			for (const partner of Object.keys(
				rulesOf(character.id, testGameCharacters())?.jinxes ?? {}
			)) {
				const pair = [character.id, partner].sort().join('+');
				expect(official.has(pair), `${character.id}.jinxes.${partner}`).toBe(true);
			}
		}
	});

	// Jinxed Coin#Related_Jinxes
	it('marks exactly the jinxes whose wording says only one can be in play', () => {
		for (const jinx of data.jinxes.all) {
			expect(jinxIsExclusive(jinx, testGameCharacters()), jinx.characters.join('+')).toBe(
				isExclusiveJinx(jinx.reason)
			);
		}
	});

	it('reads either side of the pair, and nothing for a jinx that is text only', () => {
		expect(jinxRulesBetween('gunsmith', 'impostor', testGameCharacters())).toEqual({
			cannotCreate: { via: 'givesAbility' }
		});
		// The Gunsmith's rule is about the Gunsmith only, so the Drunk's side has none.
		expect(jinxRulesBetween('impostor', 'gunsmith', testGameCharacters())).toBeUndefined();
		// The Peeping Tom's file says what happens to the Runaway Heiress (`who: "partner"`), read from her side,
		// with the condition turned round to hers.
		expect(jinxRulesBetween('runawayheiress', 'peepingtom', testGameCharacters())).toEqual({
			patch: { when: ['partner-in-play'], parts: { impairs: { self: { reason: 'poisoned' } } } }
		});
		expect(jinxRulesBetween('peepingtom', 'runawayheiress', testGameCharacters())).toBeUndefined();
		expect(jinxRulesBetween('nightporter', 'auditor', testGameCharacters())).toBeUndefined();
	});

	it('reads a bare main value, true, or an object with who and when', () => {
		const issues = new Issues();
		expect(
			readJinxRules(
				{
					a: { noKill: 'token', notDeclared: true },
					b: {
						impairs: { who: 'both', kind: 'drunk', unlessImpaired: true },
						grimoire: { hides: ['partner', 'demon'], when: ['partner-in-play'] }
					},
					c: {
						cannotCreate: { via: 'changesCharacter', when: [{ afterDay: 5 }] },
						carriedBy: { marked: 'Is The Beast', who: 'partner' },
						learns: { what: 'no-ability', when: [{ night: 1 }, 'self-alive'] }
					}
				},
				'jinxes',
				issues
			)
		).toEqual({
			a: { noKill: { on: 'token' }, notDeclared: {} },
			b: {
				impairs: { who: 'both', kind: 'drunk', unlessImpaired: true },
				grimoire: { hides: ['partner', 'demon'], when: ['partner-in-play'] }
			},
			c: {
				cannotCreate: { via: 'changesCharacter', when: [{ afterDay: 5 }] },
				carriedBy: { marked: 'Is The Beast', who: 'partner' },
				learns: { what: 'no-ability', when: [{ night: 1 }, 'self-alive'] }
			}
		});
		expect(issues.list).toEqual([]);
		const bad = new Issues();
		readJinxRules(
			{
				a: { notDeclared: { who: 'both' } },
				b: { trueInfo: { when: ['sometimes'] } },
				c: { trueInfo: { when: [{ day: 0 }] } },
				d: { trueInfo: { when: [] } },
				e: { trueInfo: { when: [{ day: 1, night: 1 }] } },
				f: { trueInfo: { when: [{ hour: 1 }] } }
			},
			'jinxes',
			bad
		);
		expect(bad.list.map((i) => i.split(': ')[0])).toEqual([
			'jinxes.a.notDeclared.who',
			'jinxes.a',
			'jinxes.b.trueInfo.when[0]',
			'jinxes.b',
			'jinxes.c.trueInfo.when[0].day',
			'jinxes.c',
			'jinxes.d.trueInfo.when',
			'jinxes.d',
			'jinxes.e.trueInfo.when[0]',
			'jinxes.e',
			'jinxes.f.trueInfo.when[0].hour',
			'jinxes.f'
		]);
	});

	it('reports an effect whose prerequisite is missing from its own rules block', () => {
		const issues = new Issues();
		readJinxRules({ a: { carriedBy: { type: 'minion' } } }, 'jinxes', issues, {});
		expect(issues.list.map((i) => i.split(': ')[0])).toEqual(['jinxes.a.carriedBy']);
		const fine = new Issues();
		readJinxRules({ a: { carriedBy: { type: 'minion' } } }, 'jinxes', fine, {
			carrierIsDemon: {}
		});
		expect(fine.list).toEqual([]);
	});

	it('reads who chooses a carrier, waking one by one, and an alignment learned (M41)', () => {
		const issues = new Issues();
		const self = { carrierIsDemon: 'Is The Beast', changesCharacter: {} };
		expect(
			readJinxRules(
				{
					a: {
						storytellerChooses: { what: 'player', via: 'carrierIsDemon' },
						wakes: { how: 'one-by-one', when: ['partner-alive'] }
					},
					b: {
						learns: {
							what: 'alignment',
							when: [{ partnerMarked: 'Friend' }, { alignment: 'evil' }]
						}
					}
				},
				'jinxes',
				issues,
				self
			)
		).toEqual({
			a: {
				storytellerChooses: { what: 'player', via: 'carrierIsDemon' },
				wakes: { how: 'one-by-one', when: ['partner-alive'] }
			},
			b: {
				learns: { what: 'alignment', when: [{ partnerMarked: 'Friend' }, { alignment: 'evil' }] }
			}
		});
		expect(issues.list).toEqual([]);
		// A carrier needs a `carrierIsDemon` token; `creating` is only for a changed player.
		const bad = new Issues();
		readJinxRules(
			{
				a: { storytellerChooses: { what: 'player', via: 'carrierIsDemon' }, wakes: 'twice' },
				b: { storytellerChooses: { what: 'player', via: 'carrierIsDemon', creating: 'partner' } },
				c: { trueInfo: { when: [{ alignment: 'grey' }] } }
			},
			'jinxes',
			bad,
			{}
		);
		expect(bad.list.map((i) => i.split(': ')[0])).toEqual([
			'jinxes.a.wakes.how',
			'jinxes.a.storytellerChooses',
			'jinxes.b.storytellerChooses.creating',
			'jinxes.b',
			'jinxes.c.trueInfo.when[0].alignment',
			'jinxes.c'
		]);
	});

	it('reports a prerequisite missing from the partner, and an effect both files set', () => {
		const rules = new Map<string, Json>([
			[
				'a',
				{ jinxes: { b: { impairs: { who: 'both', kind: 'poisoned', unlessImpaired: true } } } }
			],
			['b', { jinxes: { a: { impairs: { who: 'both', kind: 'drunk', unlessImpaired: true } } } }]
		]);
		const read = (id: string) => {
			const raw = rules.get(id)!;
			return { jinxes: readJinxRules(raw.jinxes, 'jinxes', new Issues()) };
		};
		const issues = new Issues();
		jinxPartnerIssues('a', read('a').jinxes!, read, 'rules/a.json.jinxes', issues);
		expect(issues.list.map((i) => i.split(': ')[0])).toEqual(['rules/a.json.jinxes.b.impairs']);

		const needs = new Issues();
		jinxPartnerIssues(
			'a',
			readJinxRules({ b: { noKill: 'token' } }, 'jinxes', new Issues())!,
			() => ({}),
			'rules/a.json.jinxes',
			needs
		);
		expect(needs.list.map((i) => i.split(': ')[0])).toEqual(['rules/a.json.jinxes.b.noKill']);
	});

	it('reads the official rules with no partner prerequisite missing and no effect set twice', () => {
		const issues = new Issues();
		for (const [id, rules] of testGameRules())
			jinxPartnerIssues(
				id,
				rules.jinxes ?? {},
				(p) => testGameRules().get(p),
				`rules/${id}.json.jinxes`,
				issues
			);
		expect(issues.list).toEqual([]);
	});

	it('reads the jinx rules that reuse other rules, and rejects bad ones', () => {
		const issues = new Issues();
		expect(
			readJinxRules(
				{
					a: { registersTo: { alignments: ['evil'], always: true } },
					b: { impairs: { who: 'both', kind: 'poisoned', unlessImpaired: true }, noKill: 'token' },
					c: { grimoire: { hides: 'all' } }
				},
				'jinxes',
				issues
			)
		).toEqual({
			a: { registersTo: { alignments: ['evil'], always: true } },
			b: {
				impairs: { who: 'both', kind: 'poisoned', unlessImpaired: true },
				noKill: { on: 'token' }
			},
			c: { grimoire: { hides: 'all' } }
		});
		expect(issues.list).toEqual([]);
		const bad = new Issues();
		readJinxRules(
			{
				a: { registersTo: { always: true } },
				b: { impairs: 'sober' },
				c: { noKill: 'sometimes' },
				d: { grimoire: ['minion', 'everyone'] }
			},
			'jinxes',
			bad
		);
		expect(bad.list.map((i) => i.split(': ')[0])).toEqual([
			'jinxes.a.registersTo',
			'jinxes.a',
			'jinxes.b.impairs.kind',
			'jinxes.b',
			'jinxes.c.noKill.on',
			'jinxes.c',
			'jinxes.d.grimoire',
			'jinxes.d'
		]);
	});

	it('reads the Doomsday Train and Stampede jinx rules, and rejects bad ones', () => {
		const issues = new Issues();
		const good = {
			a: { endsGame: { kind: 'nominated-marked-executed', winner: 'good', token: 'Safe' } },
			b: { endsGame: { kind: 'nominated-marked-executed', winner: 'good' } },
			c: { endsGame: { kind: 'marked-executed', token: 'Grandchild', winner: 'evil' } },
			d: { endsGame: { kind: 'day-without-execution', day: 5, winner: 'good' } },
			e: {
				cannotCreate: { via: 'changesCharacter', when: [{ afterDay: 5 }] }
			}
		};
		const expanded = Object.fromEntries(
			Object.entries(good).map(([id, rules]) => [
				id,
				'endsGame' in rules ? { endsGame: presetJinxEnd(rules.endsGame as JinxEnd) } : rules
			])
		);
		expect(readJinxRules(good, 'jinxes', issues)).toEqual(expanded);
		expect(issues.list).toEqual([]);
		const bad = new Issues();
		readJinxRules(
			{
				a: { endsGame: { kind: 'marked-executed', winner: 'evil' } },
				b: { endsGame: { kind: 'day-without-execution', winner: 'good' } },
				c: { endsGame: { kind: 'nominated-marked-executed', winner: 'good', day: 5 } },
				d: { endsGame: { kind: 'sometimes', winner: 'good' } },
				e: {
					cannotCreate: { via: 'changesCharacter', when: [{ afterDay: 2.5 }] }
				}
			},
			'jinxes',
			bad
		);
		expect(bad.list.map((i) => i.split(': ')[0])).toEqual([
			'jinxes.a.endsGame.token',
			'jinxes.a',
			'jinxes.b.endsGame.day',
			'jinxes.b',
			'jinxes.c.endsGame.day',
			'jinxes.c',
			'jinxes.d.endsGame.kind',
			'jinxes.d',
			'jinxes.e.cannotCreate.when[0].afterDay',
			'jinxes.e'
		]);
	});

	it('reads the Land Boss jinx rules, and rejects bad ones', () => {
		const issues = new Issues();
		const good = {
			a: { notDeclared: {}, keepsProtection: {}, learns: { what: 'partner-choice' } },
			b: {
				patch: {
					who: 'partner',
					when: ['self-in-play'],
					parts: { impairs: { self: { reason: 'no-ability' } } }
				},
				noExecuteNow: { player: 'partner' }
			},
			c: { noExecuteNow: { player: 'marked', token: 'Fear' } }
		};
		const expanded = Object.fromEntries(
			Object.entries(good).map(([id, rules]) => [
				id,
				'endsGame' in rules ? { endsGame: presetJinxEnd(rules.endsGame as JinxEnd) } : rules
			])
		);
		expect(readJinxRules(good, 'jinxes', issues)).toEqual(expanded);
		expect(issues.list).toEqual([]);
		const bad = new Issues();
		readJinxRules(
			{
				a: { noExecuteNow: 'marked' },
				b: { noExecuteNow: 'everyone' },
				c: { notDeclared: 'yes' }
			},
			'jinxes',
			bad
		);
		expect(bad.list.map((i) => i.split(': ')[0])).toEqual([
			'jinxes.a.noExecuteNow.token',
			'jinxes.a',
			'jinxes.b.noExecuteNow.player',
			'jinxes.b',
			'jinxes.c.notDeclared',
			'jinxes.c'
		]);
	});

	it("reads Baby in the Basket's babysitting jinx rules, and rejects bad ones", () => {
		const issues = new Issues();
		const good = {
			a: { alsoBecomes: { type: 'minion' } },
			b: { carriedBy: { type: 'minion', when: ['partner-alive'] } },
			c: { carriedBy: { marked: 'Is The Beast' } },
			d: { diesWhenExecuted: { when: [{ marked: 'Is The Beast' }] } }
		};
		const expanded = Object.fromEntries(
			Object.entries(good).map(([id, rules]) => [
				id,
				'endsGame' in rules ? { endsGame: presetJinxEnd(rules.endsGame as JinxEnd) } : rules
			])
		);
		expect(readJinxRules(good, 'jinxes', issues)).toEqual(expanded);
		expect(issues.list).toEqual([]);
		const bad = new Issues();
		readJinxRules(
			{
				a: { alsoBecomes: 'bluffer' },
				b: { carriedBy: { type: 'minion', marked: 'Is The Beast' } },
				c: { diesWhenExecuted: 3 }
			},
			'jinxes',
			bad
		);
		expect(bad.list.map((i) => i.split(': ')[0])).toEqual([
			'jinxes.a.alsoBecomes.type',
			'jinxes.a',
			'jinxes.b.carriedBy',
			'jinxes.b',
			'jinxes.c.diesWhenExecuted',
			'jinxes.c'
		]);
	});

	it('reads the night choice jinx rules, and rejects bad ones', () => {
		const issues = new Issues();
		const good = {
			a: { nightChoice: { chooses: 'good', partner: 'acts' } },
			b: { nightChoice: { chooses: 'any', partner: 'dies' } }
		};
		const expanded = Object.fromEntries(
			Object.entries(good).map(([id, rules]) => [
				id,
				'endsGame' in rules ? { endsGame: presetJinxEnd(rules.endsGame as JinxEnd) } : rules
			])
		);
		expect(readJinxRules(good, 'jinxes', issues)).toEqual(expanded);
		expect(issues.list).toEqual([]);
		const bad = new Issues();
		readJinxRules(
			{
				a: { nightChoice: { chooses: 'evil', partner: 'acts' } },
				b: { nightChoice: { chooses: 'good' } },
				c: { nightChoice: { chooses: 'good', partner: 'acts', night: 2 } }
			},
			'jinxes',
			bad
		);
		expect(bad.list.map((i) => i.split(': ')[0])).toEqual([
			'jinxes.a.nightChoice.chooses',
			'jinxes.a',
			'jinxes.b.nightChoice.partner',
			'jinxes.b',
			'jinxes.c.nightChoice.night',
			'jinxes.c'
		]);
	});

	it('names only tokens the partner has, in each endsGame jinx', () => {
		for (const character of data.characters) {
			for (const [partner, rule] of Object.entries(
				rulesOf(character.id, testGameCharacters())?.jinxes ?? {}
			)) {
				const token = rule.endsGame?.token;
				if (token === undefined) continue;
				const reminders = data.byId.get(partner)?.reminders ?? [];
				expect(reminders, `${character.id}.jinxes.${partner}`).toContain(token);
			}
		}
	});

	it("reads only the owner's side for what one character does to the other", () => {
		const of = (ids: string[]): Script => ({
			meta: { name: 'Jinxed' },
			entries: ids.map((id) => ({ kind: 'official' as const, id }))
		});
		const script = of(['peepingtom', 'cardcounter', 'outlaw']);
		const both = { script: of(['peepingtom', 'cardcounter', 'outlaw', 'blindloyalty']) };
		expect(
			ownJinxRules(both, 'peepingtom', 'blindloyalty', testGameCharacters())?.registersTo
		).toEqual({
			alignments: ['evil'],
			always: true
		});
		expect(ownJinxRules(both, 'blindloyalty', 'peepingtom', testGameCharacters())).toBeUndefined();
		// Not in effect unless the script holds both.
		expect(
			ownJinxRules({ script }, 'peepingtom', 'blindloyalty', testGameCharacters())
		).toBeUndefined();
		expect(
			ownJinxes(both, 'peepingtom', (r) => r.registersTo !== undefined, testGameCharacters())
		).toEqual([
			{ partner: 'blindloyalty', rule: { registersTo: { alignments: ['evil'], always: true } } }
		]);
		expect(
			jinxedWith(both, 'blindloyalty', (r) => r.registersTo !== undefined, testGameCharacters())
		).toEqual([
			{ characterId: 'peepingtom', rule: { registersTo: { alignments: ['evil'], always: true } } }
		]);
	});

	it('adds a jinx registration to the usual ones, or replaces them when always', () => {
		const usual = {
			alignments: ['evil', 'good'] as const,
			types: ['minion', 'townsfolk'] as const
		};
		expect(registeredTo(usual, { alignments: ['evil'], always: true })).toEqual({
			alignments: ['evil'],
			types: ['minion', 'townsfolk']
		});
		expect(
			registeredTo({ alignments: ['good'], types: ['townsfolk'] }, { alignments: ['evil'] })
		).toEqual({ alignments: ['good', 'evil'], types: ['townsfolk'] });
		expect(
			registeredTo({ alignments: ['evil'], types: ['minion'] }, { types: ['demon'], always: true })
		).toEqual({ alignments: ['evil'], types: ['demon'] });
	});

	it("reads a custom character's own jinx rules", () => {
		const custom = new Map([
			[
				'giver',
				{ rules: { jinxes: { cardcounter: { cannotCreate: { via: 'givesAbility' as const } } } } }
			]
		]);
		expect(barredAbilities('giver', ['giver', 'cardcounter', 'pianoplayer'], custom)).toEqual([
			'cardcounter'
		]);
	});

	it("reads a custom character's givenInstead and partner keys", () => {
		const custom = new Map([
			[
				'giver',
				{
					rules: {
						jinxes: {
							peepingtom: { givenInstead: { instead: 'a-minion' as const } },
							cardcounter: { spareToken: {}, noTurnGood: {} }
						}
					}
				}
			]
		]);
		const script = ['giver', 'cardcounter', 'peepingtom', 'pianoplayer'];
		expect(givenInstead('giver', 'peepingtom', script, custom)).toEqual({ instead: 'a-minion' });
		expect(givenInstead('giver', 'cardcounter', script, custom)).toBeUndefined();
		expect(givenInstead('giver', 'peepingtom', ['giver'], custom)).toBeUndefined();
		expect(jinxedPartners('giver', 'spareToken', script, custom)).toEqual(['cardcounter']);
		expect(jinxedPartners('giver', 'noTurnGood', script, custom)).toEqual(['cardcounter']);
		expect(jinxedPartners('giver', 'storytellerPicksPlayer', script, custom)).toEqual([]);
	});

	it("reads a custom character's rule written in its partner's block", () => {
		// The rule lives with the giver, and is about the official partner (`who: "partner"`).
		const custom = new Map([
			[
				'giver',
				{
					rules: {
						jinxes: {
							cardcounter: {
								patch: {
									who: 'partner' as const,
									parts: { impairs: { self: { reason: 'drunk' as const } } }
								}
							}
						}
					}
				}
			]
		]);
		expect(jinxRulesBetween('cardcounter', 'giver', custom)).toEqual({
			patch: { parts: { impairs: { self: { reason: 'drunk' } } } }
		});
		expect(jinxRulesBetween('giver', 'cardcounter', custom)).toBeUndefined();
	});
});

describe('jinxesOnStep', () => {
	const jinxes = scriptJinxes(
		data.jinxes,
		['peepingtom', 'illusionist', 'fogbank', 'cardcounter'],
		undefined,
		testGameCharacters()
	);
	const pairs = (list: readonly { characters: readonly string[] }[]) =>
		list.map((j) => [...j.characters].sort().join('+'));

	// House Exceptions: a jinx is in effect while both are in play.
	it('shows each jinx on both characters once both are in play', () => {
		const inPlay = ['peepingtom', 'fogbank', 'cardcounter'];
		expect(pairs(jinxesOnStep(jinxes, 'peepingtom', inPlay))).toEqual(['fogbank+peepingtom']);
		expect(pairs(jinxesOnStep(jinxes, 'fogbank', inPlay))).toEqual(['fogbank+peepingtom']);
		expect(jinxesOnStep(jinxes, 'cardcounter', inPlay)).toEqual([]);
	});

	it('shows every jinx a character has with characters in play, in the given order', () => {
		const inPlay = ['peepingtom', 'illusionist', 'fogbank'];
		expect(pairs(jinxesOnStep(jinxes, 'peepingtom', inPlay))).toEqual(
			pairs(jinxes.filter((j) => j.characters.includes('peepingtom')))
		);
		expect(pairs(jinxesOnStep(jinxes, 'illusionist', inPlay))).toEqual(['illusionist+peepingtom']);
	});

	it('shows nothing while only one of the pair is in play, or the character is not', () => {
		expect(jinxesOnStep(jinxes, 'peepingtom', ['peepingtom', 'cardcounter'])).toEqual([]);
		expect(jinxesOnStep(jinxes, 'peepingtom', ['illusionist', 'fogbank'])).toEqual([]);
	});

	it("keeps a script's own wording as it is", () => {
		const own = scriptJinxes(
			data.jinxes,
			['peepingtom', 'custom'],
			[{ characters: ['custom', 'peepingtom'], reason: 'Homebrew wording.' }],
			testGameCharacters()
		);
		expect(jinxesOnStep(own, 'custom', ['peepingtom', 'custom']).map((j) => j.reason)).toEqual([
			'Homebrew wording.'
		]);
	});
});
