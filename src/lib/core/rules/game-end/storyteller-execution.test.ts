/**
 * Nominating and executing the Storyteller:
 * any living player may nominate the Storyteller, and an execution of the Storyteller ends
 * the game. Good wins if the Sceptic is in play, even dead; otherwise evil wins.
 */
import { describe, expect, it } from 'vitest';
import { warned } from '#lib/core/model/fixtures.test-support.ts';
import type { Script } from '#lib/core/data/index.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { gameEnds } from './game-end.ts';
import { storytellerNominee, storytellerNominators } from '#lib/core/rules/day/nominations.ts';

describe('nominating the Storyteller', () => {
	it('is offered when the Sceptic is in play', () => {
		const s = scenario(['sceptic', 'cardcounter', 'pianoplayer']);
		expect(storytellerNominee(s.game, s.characters)).toBe(true);
	});

	// Trevor, 2026-11-02: an option in every game that has the Sceptic or could have it.
	it('is offered when the script has the Sceptic and it is not in play', () => {
		const script = (ids: string[]): Script => ({
			meta: { name: 'Test' },
			entries: ids.map((id) => ({ kind: 'official', id }))
		});
		const cast = ['cardcounter', 'pianoplayer', 'outlaw'];
		const withAtheist = scenario(cast, { script: script([...cast, 'sceptic']) });
		expect(storytellerNominee(withAtheist.game, withAtheist.characters)).toBe(true);
		const without = scenario(cast, { script: script(cast) });
		expect(storytellerNominee(without.game, without.characters)).toBe(false);
	});

	it('counts as the nominator’s nomination today', () => {
		const s = scenario(['sceptic', 'cardcounter', 'pianoplayer']).do((at) => ({
			type: 'NominateStoryteller',
			nominator: at.seat('cardcounter')
		}));
		expect(storytellerNominators(s.game)).toEqual([s.seat('cardcounter')]);
		expect(
			warned(s.session, s.ctx, {
				type: 'Nominate',
				nominator: s.seat('cardcounter'),
				nominee: s.seat('pianoplayer')
			})
		).toContain('already-nominated');
		expect(
			warned(s.session, s.ctx, { type: 'NominateStoryteller', nominator: s.seat('pianoplayer') })
		).toContain('already-nominee');
	});

	it('warns when a dead player nominates the Storyteller', () => {
		const s = scenario(['sceptic', 'cardcounter', 'pianoplayer']).dies('cardcounter');
		expect(
			warned(s.session, s.ctx, { type: 'NominateStoryteller', nominator: s.seat('cardcounter') })
		).toContain('dead-nominator');
	});
});

describe('executing the Storyteller', () => {
	it('with the Sceptic in play, good wins, even if the Sceptic is dead', () => {
		const s = scenario(['sceptic', 'cardcounter', 'pianoplayer']).dies('sceptic').do({
			type: 'ExecuteStoryteller'
		});
		expect(gameEnds(s.game, s.characters)[0]).toMatchObject({
			rule: 'storyteller-executed',
			winner: 'good',
			characterId: 'sceptic',
			seats: [s.seat('sceptic')]
		});
	});

	it('with no Sceptic in play, evil wins', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'outlaw']).do({ type: 'ExecuteStoryteller' });
		const [end] = gameEnds(s.game, s.characters);
		expect(end).toMatchObject({ rule: 'storyteller-executed', winner: 'evil', seats: [] });
		expect(end.characterId).toBeUndefined();
	});

	it('the Drunk who thinks they are the Sceptic is not the Sceptic: evil wins', () => {
		const s = scenario(['impostor', 'cardcounter', 'pianoplayer', 'outlaw']).do({
			type: 'ExecuteStoryteller'
		});
		expect(gameEnds(s.game, s.characters)[0]).toMatchObject({ winner: 'evil' });
	});

	it('warns on a second execution today', () => {
		const s = scenario(['sceptic', 'cardcounter', 'pianoplayer']).execute('cardcounter');
		expect(warned(s.session, s.ctx, { type: 'ExecuteStoryteller' })).toContain('already-executed');
		const t = scenario(['sceptic', 'cardcounter', 'pianoplayer']).do({
			type: 'ExecuteStoryteller'
		});
		expect(warned(t.session, t.ctx, { type: 'Execute', seatId: t.seat('cardcounter') })).toContain(
			'already-executed'
		);
	});
});
