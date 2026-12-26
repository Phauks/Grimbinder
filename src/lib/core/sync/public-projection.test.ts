import type { CornerLine } from './corner-lines.ts';
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import { castGame, newGame, run } from '#lib/core/model/fixtures.test-support.ts';
import { parsePublicLook, publicProjection } from './public-projection.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';
import { publicHistory } from './public-history.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve'];

/** A game full of private information: characters, alignments, reminders, bluffs, bag. */
function busyGame() {
	const { session, ctx, seats } = newGame(names);
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: seats[0], characterId: 'outlaw' },
		{ type: 'AssignCharacter', seatId: seats[1], characterId: 'barkeep' },
		{
			type: 'AddReminder',
			seatId: seats[1],
			reminder: { characterId: 'impostor', label: 'Is The Impostor' }
		},
		{ type: 'AssignCharacter', seatId: seats[2], characterId: 'revenant' },
		{ type: 'AddReminder', seatId: seats[2], reminder: { characterId: 'revenant', label: 'Dead' } },
		{ type: 'AssignCharacter', seatId: seats[3], characterId: 'panhandler', alignment: 'evil' },
		{ type: 'AssignCharacter', seatId: seats[4], characterId: 'apothecary' },
		{
			type: 'SetOverride',
			seatId: seats[4],
			override: { field: 'registersAsDead', value: true, note: 'secret note' }
		},
		{ type: 'SetOverride', seatId: seats[0], override: { field: 'alignment', value: 'good' } },
		{ type: 'SetDead', seatId: seats[3], dead: true, cause: 'gunfighter' },
		{ type: 'SetDead', seatId: seats[1], dead: true, cause: 'execution' },
		{ type: 'SetDead', seatId: seats[1], dead: false },
		{ type: 'SetDead', seatId: seats[4], dead: true, cause: 'demon' },
		{ type: 'SetDeathCause', seatId: seats[4], cause: 'outlaw' },
		{ type: 'SetDead', seatId: seats[4], dead: false },
		{
			type: 'AddNightStepOverride',
			override: { kind: 'add', id: 'night-secret', text: 'night secret', after: null }
		},
		{
			type: 'AddDayReminderOverride',
			override: { kind: 'add', key: 'day-secret', group: 'vote', text: 'day secret' }
		},
		{ type: 'SpendGhostVote', seatId: seats[3] },
		{ type: 'AddRuleCharacter', characterId: 'houseexceptions' },
		{ type: 'SetBluffs', set: 0, characterIds: ['cardcounter', 'deputy', 'folkhero'] },
		{
			type: 'BuildBag',
			includeTravellers: false,
			tiles: [{ shows: 'pianoplayer', grimoire: 'pianoplayer' }]
		},
		{ type: 'SwapSeats', seatA: seats[0], seatB: seats[1] },
		// The day log: nominations and executions are public, the rest is not.
		{ type: 'Nominate', nominator: seats[0], nominee: seats[1] },
		{ type: 'Execute', seatId: seats[1] },
		{ type: 'UseAbility', seatId: seats[1], characterId: 'barkeep' },
		{ type: 'DayNote', characterId: 'barkeep', seatId: seats[1], text: 'day note secret' },
		{ type: 'SetDayMark', mark: 'demon-voted', value: true },
		{ type: 'SetGameNote', title: 'Plan', text: 'game notes secret', hidden: false },
		{
			type: 'RecordNightInfo',
			seatId: seats[1],
			characterId: 'barkeep',
			text: 'info secret',
			reminders: [{ seatId: seats[2], reminder: { characterId: 'barkeep', label: 'Wrong' } }]
		}
	);
	return { game: s.game, seats, session: s, ctx };
}

describe('publicProjection', () => {
	it('has names, seat order, deaths and ghost votes', () => {
		const { game, seats, ctx } = busyGame();
		expect(publicProjection(game, undefined, undefined, undefined, ctx.characters)).toEqual({
			ruleCharacters: ['houseexceptions'],
			seats: [
				{ seatId: seats[1], seatNumber: 1, playerName: 'Ben', dead: false },
				{ seatId: seats[0], seatNumber: 2, playerName: 'Ana', dead: false },
				// The Revenant's first death looks like a death to the town, ghost vote and all.
				{ seatId: seats[2], seatNumber: 3, playerName: 'Cat', dead: true, ghostVote: 'unused' },
				{ seatId: seats[3], seatNumber: 4, playerName: 'Dev', dead: true, ghostVote: 'used' },
				// A Storyteller override is private, so it does not show as a death.
				{ seatId: seats[4], seatNumber: 5, playerName: 'Eve', dead: false }
			].map((s) => (s.seatId === seats[1] ? { ...s, dead: true, ghostVote: 'unused' } : s))
		});
	});

	it('carries where the board draws the seats, and nothing else of the layout (plan J13)', () => {
		const { game, seats } = busyGame();
		expect(
			publicProjection(game, undefined, { shape: 'oval', gaps: {}, placed: {} })
		).not.toHaveProperty('layout');
		const placed = { x: 20, y: 30, note: 'secret' } as { x: number; y: number };
		const layout = { shape: 'circle', gaps: { [seats[0]]: 1 }, placed: { [seats[1]]: placed } };
		expect(publicProjection(game, undefined, layout).layout).toEqual({
			shape: 'circle',
			gaps: { [seats[0]]: 1 },
			placed: { [seats[1]]: { x: 20, y: 30 } }
		});
	});

	it("carries the board's shape, even round the plain oval (Trevor, 2026-10-27)", () => {
		const { game } = busyGame();
		const layout = { shape: 'oval', gaps: {}, placed: {}, aspect: 2.06 };
		expect(publicProjection(game, undefined, layout).layout).toEqual(layout);
	});

	it("carries the game's info and what the board hides of it, and nothing else (Trevor, 2026-10-24)", () => {
		const { game } = busyGame();
		expect(publicProjection(game)).not.toHaveProperty('corner');
		const corner = {
			game: 'Werewolf',
			mode: 'World Cup',
			rules: ['House Exceptions limit'],
			phase: { kind: 'night', number: 2, secret: 'x' } as { kind: 'night'; number: number },
			gameTime: { begun: true, startedAt: 1000 },
			watchers: 3,
			version: '2.0',
			players: '8 (5 Townsfolk, 1 Outsider, 1 Minion, 1 Demon)',
			hidden: ['players', 'author', 'secret'] as CornerLine[],
			grimoire: 'secret'
		};
		expect(publicProjection(game, undefined, undefined, corner).corner).toEqual({
			game: 'Werewolf',
			mode: 'World Cup',
			rules: ['House Exceptions limit'],
			phase: { kind: 'night', number: 2 },
			gameTime: { begun: true, startedAt: 1000 },
			watchers: 3,
			version: '2.0',
			players: '8 (5 Townsfolk, 1 Outsider, 1 Minion, 1 Demon)',
			hidden: ['author', 'players']
		});
		// A board that hides nothing says so by leaving `hidden` out.
		expect(publicProjection(game, undefined, undefined, { rules: [] }).corner).toEqual({
			rules: []
		});
	});

	it('carries the day timer as the Storyteller shows it to players (Trevor, 2026-10-26)', () => {
		const { game } = busyGame();
		expect(publicProjection(game)).not.toHaveProperty('timer');
		const timer = {
			durationMs: 60_000,
			elapsedMs: 0,
			startedAt: 5,
			mode: 'down' as const,
			look: 'sun' as const,
			grimoire: 'secret'
		};
		expect(
			publicProjection(game, undefined, undefined, undefined, undefined, [], timer).timer
		).toEqual({ durationMs: 60_000, elapsedMs: 0, startedAt: 5, mode: 'down', look: 'sun' });
	});

	it("carries where the game is up to for players' status line (Trevor, 2026-10-26)", () => {
		const { game } = busyGame();
		expect(publicProjection(game)).not.toHaveProperty('now');
		const town = { kind: 'town' as const, number: 2, secret: true };
		expect(
			publicProjection(game, undefined, undefined, undefined, undefined, [], undefined, town).now
		).toEqual({ kind: 'town', number: 2 });
	});

	it('carries what phones show beside Setup, as the Storyteller chose (Trevor, 2026-10-28)', () => {
		const { game } = busyGame();
		expect(publicProjection(game)).not.toHaveProperty('setupLook');
		const at = (look: unknown) =>
			publicProjection(
				game,
				undefined,
				undefined,
				undefined,
				undefined,
				[],
				undefined,
				{ kind: 'setup' },
				undefined,
				look as 'town'
			).setupLook;
		expect(at('town')).toBe('town');
		expect(at('fireworks')).toBeUndefined();
	});

	it('carries the game mode and special rules, and nothing for a Standard game', () => {
		const { game } = busyGame();
		expect(publicProjection(game)).not.toHaveProperty('rules');
		const rules = [
			{ id: 'mode', name: 'Mode' },
			{ id: 'rule', name: 'Rule', text: 'Text.' }
		];
		expect(publicProjection(game, undefined, undefined, undefined, undefined, rules).rules).toEqual(
			rules
		);
	});

	// Fabled and Loric:
	// both are announced to the town (Trevor, 2026-10-27).
	it('names the Fabled and Loric in play, and nothing when there are none', () => {
		const { session, ctx } = castGame([
			'cardcounter',
			'outlaw',
			'pianoplayer',
			'folkhero',
			'apothecary'
		]);
		const s = run(
			session,
			ctx,
			{ type: 'AddRuleCharacter', characterId: 'looseheadcount' },
			{ type: 'AddRuleCharacter', characterId: 'housebrew' }
		);
		expect(publicProjection(s.game).ruleCharacters).toEqual(['looseheadcount', 'housebrew']);
		expect(publicProjection(session.game)).not.toHaveProperty('ruleCharacters');
	});

	it('leaks no characters, alignments, reminders, overrides, bluffs or bag', () => {
		const { game } = busyGame();
		const json = JSON.stringify(publicProjection(game));
		const secrets = new Set<string>([
			'good',
			'evil',
			'secret note',
			'registersAsDead',
			'night-secret',
			'night secret',
			'day-secret',
			'day secret',
			'day note secret',
			'game notes secret',
			'info secret',
			'demonVoted',
			'ability',
			'note',
			'info'
		]);
		for (const seat of Object.values(game.seats)) {
			if (seat.characterId) secrets.add(seat.characterId);
			for (const r of seat.reminders)
				[r.reminderId, r.characterId, r.label].forEach((x) => secrets.add(x));
		}
		game.bluffs.flat().forEach((id) => secrets.add(id));
		for (const tile of Object.values(game.bag!.tiles)) {
			[tile.tileId, tile.shows, tile.grimoire].forEach((x) => secrets.add(x));
		}
		secrets.add(game.gameId);
		secrets.add(game.script.meta!.name);
		expect(secrets.size).toBeGreaterThan(15);
		for (const secret of secrets) expect(json).not.toContain(`"${secret}"`);
		for (const secret of secrets) expect(json).not.toContain(secret);

		// Only allow-listed keys, so a new private field cannot slip in.
		const keys = new Set<string>();
		JSON.parse(json, (key, value) => {
			if (key !== '' && Number.isNaN(Number(key))) keys.add(key);
			return value;
		});
		expect([...keys].sort()).toEqual(
			[
				'dead',
				'ghostVote',
				'playerName',
				'seatId',
				'seatNumber',
				'seats',
				// The Fabled and Loric are announced to the town (Trevor, 2026-10-27).
				'ruleCharacters'
			].sort()
		);
	});

	it('leaks no cause of death, which can reveal a character', () => {
		const { game, seats } = busyGame();
		const dev = game.seats[seats[3]];
		expect(dev).toMatchObject({ dead: true, deathCause: 'gunfighter' });
		const json = JSON.stringify(publicProjection(game));
		expect(json).not.toContain('deathCause');
		expect(json).not.toContain('gunfighter');
		// The view of a dead player is the same whatever the cause.
		const noCause = { ...game, seats: { ...game.seats, [dev.seatId]: { ...dev } } };
		delete noCause.seats[dev.seatId].deathCause;
		expect(publicProjection(noCause)).toEqual(publicProjection(game));
	});

	it("leaks no Storyteller's seat notes", () => {
		const { session, ctx, seats } = newGame(5);
		const s = run(session, ctx, {
			type: 'SetSeatNote',
			seatId: seats[0],
			title: 'secret title',
			text: 'secret word',
			hidden: false
		});
		expect(JSON.stringify(publicProjection(s.game))).not.toContain('secret word');
		expect(JSON.stringify(publicProjection(s.game))).not.toContain('secret title');
	});

	it('leaks no night-order or day-reminder overrides', () => {
		const { game } = busyGame();
		expect(game.nightOrderOverrides).toHaveLength(1);
		expect(game.dayReminderOverrides).toHaveLength(1);
		const bare = { ...game, nightOrderOverrides: [], dayReminderOverrides: [] };
		expect(publicProjection(game)).toEqual(publicProjection(bare));
	});

	it("tells players' History only what happened in front of everyone", () => {
		const { session, ctx } = busyGame();
		const history = publicHistory({ log: session.log, characters: ctx.characters });
		const keys = new Set<string>();
		JSON.stringify(history, (key, value: unknown) => {
			if (key && Number.isNaN(Number(key))) keys.add(key);
			return value;
		});
		const allowed = ['seats', 'stages', 'kind', 'number', 'died', 'revived', 'nominations'];
		allowed.push('by', 'of', 'votes', 'hands', 'count', 'needed', 'secret', 'result');
		allowed.push('executed', 'exiled');
		expect([...keys].filter((key) => !allowed.includes(key))).toEqual([]);
		expect(JSON.stringify(history)).not.toMatch(/secret|washerwoman|zombuul|imp/i);
	});

	it('leaves out names that are not set', () => {
		const { session } = newGame(2);
		const state = publicProjection(session.game);
		expect(state.seats.every((s) => !('playerName' in s))).toBe(true);
		expect('storytellerName' in state).toBe(false);
	});

	it("shows each player's own avatar and frame, and none where they picked none (plan R6)", () => {
		const { session, ctx, seats } = newGame(2);
		const s = run(session, ctx, {
			type: 'SetSeatLook',
			seatId: seats[0],
			avatar: 'initials',
			frame: 'ring'
		});
		const [first, second] = publicProjection(s.game).seats;
		expect(first).toMatchObject({ avatar: 'initials', frame: 'ring' });
		expect('avatar' in second || 'frame' in second).toBe(false);
	});

	it("shows the Storyteller's name, which the table already knows", () => {
		const { session, ctx } = newGame(2);
		const named = run(session, ctx, { type: 'SetStorytellerName', name: 'Sam' });
		expect(publicProjection(named.game).storytellerName).toBe('Sam');
		const cleared = run(named, ctx, { type: 'SetStorytellerName' });
		expect('storytellerName' in publicProjection(cleared.game)).toBe(false);
	});

	// Travellers tell the town who they are.
	it("shows a Traveller's character only when the caller says the town knows it", () => {
		const s = busyGame();
		const travellers = new Set(['panhandler']);
		const shown = publicProjection(s.game, (seat) => travellers.has(seat.characterId!));
		expect(shown.seats.flatMap((seat) => (seat.traveller ? [seat.traveller] : []))).toEqual([
			'panhandler'
		]);
		// Hidden Travellers (Stowed Away), or no answer: no character at all.
		expect(publicProjection(s.game, () => false).seats.some((seat) => 'traveller' in seat)).toBe(
			false
		);
		expect(publicProjection(s.game).seats.some((seat) => 'traveller' in seat)).toBe(false);
	});

	// Werewolf shows the dead player's card to everyone (Plotkin: "He reveals his card, showing
	// what he was", https://www.eblong.com/zarf/werewolf.html); Blood on the Clocktower doesn't.
	it("shows a dead player's character only when the game reveals it", () => {
		const s = busyGame();
		expect(publicProjection(s.game).seats.some((seat) => 'revealed' in seat)).toBe(false);
		const meta = { ...s.game.script.meta, name: 'Classic Werewolf', game: WEREWOLF };
		const shown = publicProjection({ ...s.game, script: { ...s.game.script, meta } });
		expect(shown.seats.map((seat) => [seat.dead, seat.revealed])).toEqual(
			s.game.seating.map((id, i) => {
				const dead = shown.seats[i].dead;
				return [dead, dead ? s.game.seats[id].characterId : undefined];
			})
		);
		expect(shown.seats.some((seat) => seat.revealed)).toBe(true);
	});

	// Trevor, 2026-12-17: ghost votes are specific to Clocktower; Werewolf's dead don't vote.
	it('shows no ghost vote, nor votes, when the game says the dead do not vote', () => {
		const s = busyGame();
		const meta = { ...s.game.script.meta, name: 'Classic Werewolf', game: WEREWOLF };
		const shown = publicProjection({ ...s.game, script: { ...s.game.script, meta } });
		expect(shown.seats.some((seat) => seat.dead)).toBe(true);
		expect(shown.seats.some((seat) => 'ghostVote' in seat || 'votes' in seat)).toBe(false);
	});
});

describe('the shared look', () => {
	it("carries the board's background, vignette and logo, and nothing else", () => {
		const { game } = busyGame();
		const look = {
			background: 'script' as const,
			vignette: 0.55,
			logo: 0.3,
			image: 'blob:secret'
		};
		expect(
			publicProjection(
				game,
				undefined,
				undefined,
				undefined,
				undefined,
				[],
				undefined,
				undefined,
				look
			).look
		).toEqual({ background: 'script', vignette: 0.55, logo: 0.3 });
	});

	it('leaves out a look until the board sends one', () => {
		expect(publicProjection(busyGame().game).look).toBeUndefined();
	});

	it('drops anything malformed from another device', () => {
		expect(parsePublicLook(undefined)).toBeUndefined();
		expect(parsePublicLook([])).toBeUndefined();
		expect(parsePublicLook({ background: 'https://example.com/a.png' })).toEqual({});
		expect(parsePublicLook({ background: 'x'.repeat(33) })).toEqual({});
		expect(parsePublicLook({ vignette: 'dark', logo: Number.NaN })).toEqual({});
		expect(parsePublicLook({ vignette: 3, logo: -1 })).toEqual({ vignette: 1, logo: 0 });
		expect(parsePublicLook({ background: 'script' })).toEqual({ background: 'script' });
		expect(parsePublicLook({ background: 'image', image: 'a'.repeat(64) })).toEqual({
			background: 'image',
			image: 'a'.repeat(64)
		});
		expect(parsePublicLook({ image: 'blob:secret' })).toEqual({});
		expect(parsePublicLook({ clock: 'b'.repeat(64) })).toEqual({ clock: 'b'.repeat(64) });
		expect(parsePublicLook({ clock: '/api/other' })).toEqual({});
	});
});

// Ghost Rider: everyone learns when the Demon kills the Ghost Rider,
// who then votes twice on each nomination; the players' grim shows that instead of a ghost vote.
describe('a Ghost Rider the Demon killed', () => {
	const die =
		(seat: number, cause?: 'demon' | 'execution' | 'outlaw') =>
		(s: string[]): Command => ({
			type: 'SetDead',
			seatId: s[seat],
			dead: true,
			...(cause ? { cause } : {})
		});
	const seatOf = (cause?: 'demon' | 'execution' | 'outlaw') => {
		const { session, ctx } = castGame(['ghostrider', 'cardcounter', 'outlaw'], die(0, cause));
		return publicProjection(session.game, undefined, undefined, undefined, ctx.characters).seats[0];
	};

	it('shows two votes and no ghost vote, by the Demon or the Outlaw', () => {
		for (const cause of ['demon', 'outlaw'] as const) {
			const seat = seatOf(cause);
			expect(seat).toMatchObject({ dead: true, votes: 2 });
			expect(seat).not.toHaveProperty('ghostVote');
		}
	});

	it('shows a ghost vote when executed, or when the cause is not recorded', () => {
		for (const cause of ['execution', undefined] as const) {
			const seat = seatOf(cause);
			expect(seat).toMatchObject({ dead: true, ghostVote: 'unused' });
			expect(seat).not.toHaveProperty('votes');
		}
	});

	it('names no character for the town without the characters', () => {
		const { session } = castGame(['ghostrider', 'cardcounter', 'outlaw'], die(0, 'demon'));
		expect(publicProjection(session.game).seats[0]).toMatchObject({ ghostVote: 'unused' });
	});
});
