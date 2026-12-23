import { describe, expect, it } from 'vitest';
import { partyRules } from '#lib/core/party/registry.ts';
import { electionParty, parseAction } from './party.ts';
import { electionRules } from './rules.ts';

const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus'];

function seeded(seed = 1) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

describe('party entry', () => {
	const party = electionParty(electionRules('crooked-council')!);

	it('starts only at 5 to 10 seats', () => {
		expect(party.minPlayers).toBe(5);
		expect(party.maxPlayers).toBe(10);
		expect(party.parseSetup({}, 4)).toBeNull();
		expect(party.parseSetup({ game: 'dry-county' }, 6)).toBeNull();
		expect(party.parseSetup({}, 6)).toEqual({ game: 'crooked-council' });
	});

	it('reads only well-formed actions from a phone', () => {
		expect(parseAction({ kind: 'vote', yes: true })).toEqual({ kind: 'vote', yes: true });
		expect(parseAction({ kind: 'vote', yes: 'yes' })).toBeNull();
		expect(parseAction({ kind: 'nominate', seats: [-1] })).toBeNull();
		expect(parseAction({ kind: 'enact', index: 1.5 })).toBeNull();
		expect(parseAction({ kind: 'power' })).toEqual({ kind: 'power' });
		expect(parseAction('veto')).toBeNull();
		expect(parseAction({ kind: 'deal' })).toBeNull();
	});

	it('has no host moves', () => {
		const game = party.start({ game: 'crooked-council' }, NAMES.slice(0, 5), seeded(), 0);
		expect(party.act(game, 'host', { kind: 'nominate', seats: [1] }, seeded(), 0)).toBe(
			'not-your-turn'
		);
	});

	it('never puts another seat\u2019s role in a seat or table view', () => {
		const game = party.start({ game: 'crooked-council' }, NAMES.slice(0, 7), seeded(3), 0);
		const view = JSON.stringify(party.tableView(game, 0));
		expect(view).not.toContain('"roles"');
		expect(view).not.toContain('"kingpin"');
		const settler = game.roles.indexOf('settler');
		expect(JSON.stringify(party.seatView(game, settler, 0))).not.toMatch(/outlaw|kingpin/);
	});
});

it("is in the room's registry", () => {
	expect(partyRules('crooked-council')?.kind).toBe('crooked-council');
});

describe('Dry County party entry', () => {
	it('reads a team, a quest card and a named seat', () => {
		expect(parseAction({ kind: 'nominate', seats: [0, 2] })).toEqual({
			kind: 'nominate',
			seats: [0, 2]
		});
		expect(parseAction({ kind: 'play', card: 'busted' })).toEqual({ kind: 'play', card: 'busted' });
		expect(parseAction({ kind: 'play', card: 3 })).toBeNull();
		expect(parseAction({ kind: 'name', seat: 2 })).toEqual({ kind: 'name', seat: 2 });
	});

	it('is in the room registry', () => {
		expect(partyRules('dry-county')?.parseSetup({}, 5)).toEqual({ game: 'dry-county' });
	});
});
