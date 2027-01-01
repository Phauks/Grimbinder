import { defaultAlignment, type Script } from '#lib/core/data/index.ts';
import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import { labGame, type LabData, type LabSetup } from '#lib/core/lab/lab-game.ts';
import { placeLabSetup } from '#lib/core/lab/lab-setup.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { replacementReminder } from '#lib/core/rules/setup/bag-characters.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { gameStarts, nightViews } from '#lib/features/board/game-progress.ts';
import { forgetGame } from '#lib/features/game/forget-game.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';

/** The lab game's script name, shown on its board. */
export const LAB_SCRIPT_NAME = 'Character Lab';

/**
 * Saves a new lab game (plan M37) through the engine's own commands, as New game, the draw and
 * the setup tokens do, and starts it (Trevor, 2026-11-04: "load game and start game should be
 * the same"): the script, every seat's character (a Drunk or Marionette seat holds the token
 * its player thinks they are, with its "Is The ..." reminder), the Fabled and Loric, the
 * Demon's bluffs and the setup reminders. Then the first night begins as Start game begins it,
 * so the game opens on the first night, or on day `startDay` when it is 1 or more (Trevor,
 * 2026-11-05: "what day of the game to start on"), each night between ended as End night ends
 * it. The last lab game, `previous`, is deleted once the new one is saved, so the lab keeps
 * only one on this device and the new game is not held up by the delete (load timing,
 * 2026-11-06).
 */
export async function loadLabGame(
	data: LabData,
	setup: LabSetup,
	previous: GameId | undefined,
	startDay = 0
): Promise<OpenGame> {
	const built = labGame(data, setup);
	// A custom character goes on the script whole, with its own jinxes, as on a homebrew script.
	const custom = data.custom ?? new Set();
	const onScript = new Set(built.script);
	const jinxes = data.jinxes.all.filter(
		({ characters: [a, b] }) =>
			(custom.has(a) || custom.has(b)) && onScript.has(a) && onScript.has(b)
	);
	// Another game's characters go on its script whole too, and the script plays that game.
	const game = setup.ruleset && setup.ruleset.id !== DEFAULT_GAME ? setup.ruleset.id : undefined;
	const script: Script = {
		meta: { name: LAB_SCRIPT_NAME, ...(game ? { ruleset: game } : {}) },
		entries: built.script.map((id) => {
			const character = custom.has(id) || game ? data.byId.get(id) : undefined;
			return character ? { kind: 'custom', character } : { kind: 'official', id };
		}),
		...(jinxes.length ? { jinxes } : {})
	};
	const open = await OpenGame.create(
		data,
		script,
		built.seats.length,
		undefined,
		undefined,
		undefined,
		{
			room: false
		}
	);
	open.game.seating.forEach((seatId, i) => {
		const characterId = built.seats[i];
		const character = data.byId.get(characterId);
		const shows = built.standIns.find((s) => s.seat === i)?.shows;
		const replaced = shows !== undefined && character ? replacementReminder(character) : undefined;
		const alignment =
			character?.type === 'traveller'
				? 'good'
				: replaced && character
					? defaultAlignment(character.type)
					: undefined;
		open.run({
			type: 'AssignCharacter',
			seatId,
			characterId: replaced ? shows! : characterId,
			...(alignment ? { alignment } : {})
		});
		if (replaced) open.run({ type: 'AddReminder', seatId, reminder: replaced });
	});
	for (const characterId of built.ruleCharacters)
		open.run({ type: 'AddRuleCharacter', characterId });
	if (built.bluffs.length) open.run({ type: 'SetBluffs', set: 0, characterIds: built.bluffs });
	if (setup.setupTokens !== false)
		placeLabSetup(open.game, open.characters, ({ seatId, reminder }) => {
			open.run({ type: 'AddReminder', seatId, reminder });
			return open.game;
		});
	for (let day = 1; day <= startDay; day++) {
		if (day > 1) open.run({ type: 'Dusk' });
		open.run({ type: 'NewDay' });
	}
	await open.save();
	if (previous) await forgetGame(previous);
	// Start game: when it started, and tonight's walk-through from its first step.
	const gameId = open.game.gameId;
	gameStarts.start(gameId);
	if (startDay === 0 && preferences.current.assistance.nightWalkthrough)
		nightViews.write(gameId, { done: [], day: 0, walk: { night: 'first', index: 0 } });
	return open;
}
