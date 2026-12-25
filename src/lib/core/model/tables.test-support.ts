/**
 * The test tables of one set of characters: a script, a deterministic engine context and games
 * cast on them. `fixtures.test-support.ts` holds the tables most tests use. Node only.
 */
import type { CharacterId, GameData, Script } from '#lib/core/data/index.ts';
import type { GameRule } from '#lib/core/model/game-rule.ts';
import {
	createGame,
	dispatch,
	type Command,
	type EngineContext,
	type GameSession
} from '#lib/core/engine/index.ts';
import { runCommands, SEAT_NAMES, steadyContext } from '#lib/core/item-tests/table.ts';
import { characterLookup, type CharacterLookup } from './characters.ts';

/** Runs commands in order and throws if any is refused. */
export const run = runCommands;

/** The codes of a decision's warnings. */
export function codes(decision: { warnings: { code: string }[] }): string[] {
	return decision.warnings.map((w) => w.code);
}

/** The code a refused command gives; throws if it was accepted. */
export function refused(session: GameSession, ctx: EngineContext, command: Command): string {
	const result = dispatch(session, command, ctx);
	if (result.ok) throw new Error(`${command.type} was accepted`);
	return result.error.code;
}

/** The warning codes an accepted command gives; throws if it was refused. */
export function warned(session: GameSession, ctx: EngineContext, command: Command): string[] {
	const result = dispatch(session, command, ctx);
	if (!result.ok) throw new Error(`${command.type} refused: ${result.error.message}`);
	return codes(result);
}

/** A step of {@link castGame}: a command, or a function of the seat ids that returns one. */
export type CastStep = Command | ((seats: string[]) => Command);

/** What {@link castGame} returns: the session, its game, the context and the seat ids. */
export type CastGame = {
	session: GameSession;
	game: GameSession['game'];
	ctx: EngineContext;
	seats: string[];
};

/** The tables of `gameData`'s characters, on a script of `scriptIds`. */
export function tablesFor(gameData: GameData, scriptIds: readonly CharacterId[]) {
	const testScript: Script = {
		meta: { name: 'Test Brewing' },
		entries: scriptIds.map((id) => ({ kind: 'official', id }))
	};
	const testCharacters: CharacterLookup = characterLookup(gameData, testScript);

	/**
	 * A deterministic context: ids `id-1`, `id-2`, ...; a clock that ticks 1000 ms per call
	 * from 2026-10-15; and a seeded random sequence (or a fixed list, repeated).
	 */
	function testContext(
		options: { characters?: CharacterLookup; random?: number[]; seed?: number } = {}
	): EngineContext {
		return steadyContext({ ...options, characters: options.characters ?? testCharacters });
	}

	/** A new game with named seats, in seating order. */
	function newGame(
		names: string[] | number,
		options: { ctx?: EngineContext; script?: Script } = {}
	): { session: GameSession; ctx: EngineContext; seats: string[] } {
		const ctx = options.ctx ?? testContext();
		const count = typeof names === 'number' ? names : names.length;
		const created = createGame(
			{ type: 'CreateGame', script: options.script ?? testScript, playerCount: count },
			ctx
		);
		if (!created.ok) throw new Error(created.error.message);
		let session = created.session;
		const seats = [...session.game.seating];
		if (Array.isArray(names)) {
			session = run(
				session,
				ctx,
				...names.map((playerName, i): Command => ({
					type: 'RenameSeat',
					seatId: seats[i],
					playerName
				}))
			);
		}
		return { session, ctx, seats };
	}

	/**
	 * A game on an empty script: no jinx or optional rule is in effect, so the game's rules readers
	 * (`rulesFor`) give each character's own rules block.
	 */
	function plainGame(): GameSession['game'] {
		return newGame(5, { script: { meta: { name: 'Plain' }, entries: [] } }).session.game;
	}

	/**
	 * {@link castGame} on another script. Its characters come from that script unless
	 * `characters` is given.
	 */
	function castWith(options: { script?: Script; characters?: CharacterLookup } = {}) {
		const characters =
			options.characters ??
			(options.script ? characterLookup(gameData, options.script) : undefined);
		return (cast: CharacterId[], ...steps: CastStep[]): CastGame => {
			const { session, ctx, seats } = newGame(SEAT_NAMES.slice(0, cast.length), {
				script: options.script,
				ctx: testContext({ characters })
			});
			const done = run(
				session,
				ctx,
				...cast.map((characterId, i): Command => ({
					type: 'AssignCharacter',
					seatId: seats[i],
					characterId
				})),
				...steps.map((step) => (typeof step === 'function' ? step(seats) : step))
			);
			return { session: done, game: done.game, ctx, seats };
		};
	}

	/**
	 * A game on the test script with one named seat per character, in seating order, then the
	 * steps run in order.
	 */
	const castGame = castWith();

	return {
		gameData,
		testScript,
		testCharacters,
		testContext,
		newGame,
		plainGame,
		castWith,
		castGame
	};
}

/** Fabled and Loric in play, as the rules a game keeps for them (M103), for a test's game. */
export function inPlayRules(ids: readonly string[]): GameRule[] {
	return ids.map((id) => ({ id, name: id, group: 'fabled', setup: {} }));
}
