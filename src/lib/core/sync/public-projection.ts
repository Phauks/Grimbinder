/**
 * Live sync (04-architecture.md §8.2): what player devices may see, and the port that
 * publishes it.
 *
 * The public projection is built field by field from an allow-list, never by copying
 * the game and deleting secrets, so a new private field cannot leak by default.
 */
import {
	registersAsDeadToken,
	seatsInOrder,
	type Game,
	type Seat,
	type SeatId
} from '#lib/core/model/index.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import type { CharacterId, PlayerName } from '#lib/core/data/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { statValues, type StatValues } from '#lib/core/model/player-stats.ts';
import { deadVote, publicVotesWithoutToken } from '#lib/core/rules/day/voting.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import {
	parsePlayersPhase,
	parseSetupLook,
	type GamePhase,
	type PlayersPhase,
	type SetupLook
} from '#lib/core/rules/game-phase.ts';
import { parsePublicTimer, type PublicDayTimer } from '#lib/core/rules/day/day-timer.ts';
import { CORNER_LINES, type CornerLine } from './corner-lines.ts';
import type { PublicBlock, PublicHistory } from './public-history.ts';
import { parsePublicSound, type PublicSound } from './room-sound.ts';
import type { AvatarId } from '#lib/core/avatars/index.ts';
import type { FrameId } from '#lib/core/frames/index.ts';
import type { ProfileWords } from '#lib/core/profile/index.ts';
import { isImageHash } from './room-images.ts';
import { parseMoving, type MovingChoice } from '#lib/core/backgrounds/moving.ts';
import { parseStill, type StillChoice } from '#lib/core/backgrounds/still.ts';
import type { SlowGame } from './slow-game.ts';

export interface PublicSeat {
	seatId: SeatId;
	/** 1-based, clockwise. */
	seatNumber: number;
	playerName?: PlayerName;
	/**
	 * Dead as the town sees it: also true for a Zombuul after its first death, which
	 * looks like a death to everyone. Storyteller overrides are private and ignored.
	 */
	dead: boolean;
	/**
	 * A dead player's ghost vote, spent in front of everyone (Trevor, 2026-10-19: the players'
	 * Grim shows "who has dead votes"). Only on seats that show as dead.
	 */
	ghostVote?: 'unused' | 'used';
	/**
	 * Dead, but voting this many times on each nomination with no ghost vote to spend, as the
	 * town learned (the Banshee killed by the Demon, `publicVotesWithoutToken`). Set in place of
	 * `ghostVote`.
	 */
	votes?: number;
	/**
	 * A Traveller's character: Travellers tell the town who they are
	 * (https://wiki.bloodontheclocktower.com/Travellers), so the players' script can show it
	 * in play (Trevor, 2026-10-19). Never set for any other character, nor when the game's
	 * mode keeps Travellers secret (Stowed Away).
	 */
	traveller?: CharacterId;
	/**
	 * A dead player's character, when the game shows it to the town on death (the ruleset's
	 * `death.reveal` is `character`, as in Werewolf and Mafia; Trevor, 2026-12-17).
	 */
	revealed?: CharacterId;
	/**
	 * Joined late in a game that exiles such players without showing their character: everyone
	 * saw them sit down, and the exile count needs it. Never set beside `traveller`.
	 */
	late?: true;
	/** At the table but not in play yet (`Seat.notInPlay`): everyone sees it. */
	notInPlay?: true;
	/**
	 * The numbers the game keeps for this player that everyone may see, by the stat's id (the
	 * ruleset's `playerStats` with `seen: 'everyone'`). One that only its player may see goes to
	 * that player's device alone (room-stats.ts); one kept from players goes nowhere.
	 */
	stats?: StatValues;
	/** The avatar and frame the seat's player picked on their phone (plan R6): theirs to show. */
	avatar?: AvatarId;
	frame?: FrameId;
}

/**
 * Where the Storyteller's board draws the seats (plan J13): its ring's shape, the gaps, and
 * the seats placed by hand, by seat id, as percentages of the board. Where people sit is
 * plain to the whole table, so phones draw the town the same way. Phones parse it before
 * use (parseSeatLayout), as they would a saved layout.
 */
export interface PublicSeatLayout {
	shape: string;
	gaps: Readonly<Record<string, number>>;
	placed: Readonly<Record<string, { x: number; y: number }>>;
	/**
	 * The Storyteller's board's shape, its width ÷ height (Trevor, 2026-10-27): phones keep
	 * each seat at the board's place round the ring, or draw the town in that shape.
	 */
	aspect?: number;
}

/** The night or day in play, or Setup before the first night begins (gamePhase). */
export type PublicPhase = GamePhase;

/**
 * The game's info, for a phone's Game info and the corner of its grim (Trevor, 2026-10-24: the
 * player grim shows "the same information in the bottom left"). Every line is here whether the
 * board shows it or not, so Game info always has them all; `hidden` names the ones the
 * Storyteller keeps off the board, and so off the corner. The table can read all of them off
 * the Storyteller's board anyway.
 */
export interface PublicCorner {
	/** The game being played, by name (Werewolf, Mafia). */
	game?: string;
	/** The game's mode, if it isn't Standard, by name. */
	mode?: string;
	/** Each special rule, by name. */
	rules: string[];
	phase?: PublicPhase;
	/** Game time: since the first night began, until End game; Setup until it has begun. */
	gameTime?: { begun: boolean; startedAt?: number; endedAt?: number };
	/** Phones with Grim view, connected now; only while the board shows how many. */
	watchers?: number;
	/** The script's version. */
	version?: string;
	/** The player count with its split by type. */
	players?: string;
	/** The lines the board doesn't show; left out when it shows them all. */
	hidden?: CornerLine[];
}

/**
 * The board's background as the Storyteller shows it (Trevor, 2026-10-26: "even if player
 * changes settings for their theme, the background for the shared grim should be the
 * same"), so every phone, Public Town and Grim view draws the town on the same background.
 * Font sizes stay each device's own, for accessibility.
 */
export interface PublicLook {
	/**
	 * `script` for the script's own image, `image` for a picture, `layers` for someone's own
	 * layers, or a built-in background's id.
	 */
	background?: string;
	/** The picture the room holds (core/sync/room-images.ts), by its hash, with `image`. */
	image?: string;
	/** A moving background and its settings, with `moving` (M43). */
	moving?: MovingChoice;
	/** The layered background the room holds (room-background.ts), by its hash, with `layers`. */
	layers?: string;
	/** A still background and its settings, with its id as `background` (M72). */
	still?: StillChoice;
	/** The nomination clock the room holds (room-clock.ts), by its hash; the app's own without. */
	clock?: string;
	/** How dark the vignette is, 0 to 1, while it is on. */
	vignette?: number;
	/** How visible the script's logo is, 0 to 1, while it is shown. */
	logo?: number;
}

/** Longest background id a look carries: a word, never a link or a picture. */
const MAX_BACKGROUND_ID = 32;

const share = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : undefined;

/**
 * A look as sent by another device, field by field: anything malformed is left out, so a
 * phone draws no background rather than something the Storyteller never chose.
 */
export function parsePublicLook(raw: unknown): PublicLook | undefined {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
	const { background, image, layers, moving, still, clock, vignette, logo } = raw as Record<
		string,
		unknown
	>;
	const look: PublicLook = {};
	if (
		typeof background === 'string' &&
		background.length <= MAX_BACKGROUND_ID &&
		/^[a-z][a-z0-9-]*$/.test(background)
	)
		look.background = background;
	if (isImageHash(image)) look.image = image;
	if (isImageHash(layers)) look.layers = layers;
	const scene = parseMoving(moving);
	if (scene) look.moving = scene;
	const surface = parseStill(still);
	if (surface) look.still = surface;
	if (isImageHash(clock)) look.clock = clock;
	const dark = share(vignette);
	if (dark !== undefined) look.vignette = dark;
	const faint = share(logo);
	if (faint !== undefined) look.logo = faint;
	return look;
}

/**
 * The game mode, unless Standard, then each special rule, with the words its About shows: the
 * table plays by them, so every copy of the script lists them (Trevor, 2026-10-24).
 */
export interface PublicRule {
	id: string;
	name: string;
	text?: string;
	/** The win conditions it writes for itself, for the players' How to win. */
	win?: string;
}

/**
 * The Storyteller's own avatar, laurel and picture (by its name among the room's pictures), as
 * a player's phone shares its own (RoomMember), so a phone shows the Storyteller's profile as
 * it shows a player's (Trevor, 2026-10-30), with their tag-line and details (2026-11-01). Each
 * is left out when none is picked.
 */
export interface PublicStoryteller extends ProfileWords {
	avatar?: AvatarId;
	frame?: FrameId;
	picture?: string;
}

export interface PublicGameState {
	/** The Storyteller's name, when the game has one: the table already knows who runs it. */
	storytellerName?: string;
	/** The Storyteller's look; left out by boards from before it, and when they pick none. */
	storyteller?: PublicStoryteller;
	/** In clockwise seating order. */
	seats: PublicSeat[];
	/**
	 * The game so far as the town saw it (public-history.ts). None while the Storyteller keeps
	 * it off players' phones (Game settings), nor in a projection made without the game's log.
	 */
	history?: PublicHistory;
	/** Who is on the block today and their votes, as the table heard them; none after a secret vote. */
	block?: PublicBlock;
	/** Left out while the board draws its seats on the plain ring. */
	layout?: PublicSeatLayout;
	/** Left out until the Storyteller's board is open. */
	corner?: PublicCorner;
	/** Left out for a Standard game with no special rules. */
	rules?: PublicRule[];
	/**
	 * The Fabled and Loric in play, which are announced to the town, so a phone can show their
	 * setup change (the Sentinel's ±1 Outsider) in the Players counts (Trevor, 2026-10-27).
	 * Left out when there are none.
	 */
	ruleCharacters?: CharacterId[];
	/**
	 * The day timer, as the Storyteller chose to show it on players' phones (Trevor,
	 * 2026-10-26); left out when the Storyteller keeps it to themself.
	 */
	timer?: PublicDayTimer;
	/**
	 * Setup, the night, the day or Town, for the status line on players' phones (Trevor,
	 * 2026-10-26); left out when the board shows no game in play.
	 */
	now?: PlayersPhase;
	/** Left out until the Storyteller's board is open. */
	look?: PublicLook;
	/** What phones show beside Setup, as the Storyteller chose; only during Setup. */
	setupLook?: SetupLook;
	/** The day or night sound and the timer's sound, for the devices that play them. */
	sound?: PublicSound;
	/** Played slowly, by text (slow-game.ts); left out at the usual pace. */
	slow?: SlowGame;
}

/** The corner's lines only, field by field, like everything else here. */
function boardCorner(corner: PublicCorner): PublicCorner {
	const { game, mode, rules, phase, gameTime, watchers, version, players } = corner;
	const view: PublicCorner = { rules: rules.map(String) };
	if (game) view.game = String(game);
	if (mode) view.mode = String(mode);
	if (phase)
		view.phase =
			phase.kind === 'setup' ? { kind: 'setup' } : { kind: phase.kind, number: phase.number };
	if (gameTime)
		view.gameTime = {
			begun: !!gameTime.begun,
			...(gameTime.startedAt !== undefined ? { startedAt: gameTime.startedAt } : {}),
			...(gameTime.endedAt !== undefined ? { endedAt: gameTime.endedAt } : {})
		};
	if (watchers) view.watchers = watchers;
	if (version) view.version = String(version);
	if (players) view.players = String(players);
	const hidden = CORNER_LINES.filter((line) => corner.hidden?.includes(line));
	if (hidden.length) view.hidden = hidden;
	return view;
}

/** The layout's parts only, or nothing when it is the plain oval ring on a board of no known shape. */
function boardLayout(layout: PublicSeatLayout): PublicSeatLayout | undefined {
	const { shape, gaps, placed, aspect } = layout;
	if (
		shape === 'oval' &&
		Object.keys(gaps).length === 0 &&
		Object.keys(placed).length === 0 &&
		aspect === undefined
	)
		return undefined;
	return {
		shape,
		gaps: { ...gaps },
		placed: Object.fromEntries(Object.entries(placed).map(([id, p]) => [id, { x: p.x, y: p.y }])),
		...(aspect !== undefined ? { aspect } : {})
	};
}

/** Whether the town sees the seat's player as dead. */
export function appearsDead(seat: Seat, characters: CharacterLookup | undefined): boolean {
	if (seat.dead) return true;
	return (
		characters !== undefined && seat.reminders.some((r) => registersAsDeadToken(r, characters))
	);
}

/**
 * @param publicTraveller Whether the seat holds a late player whose character the town knows: the
 *   caller knows the character types and the game's mode. Left out, no character is shown.
 * @param layout Where the board draws the seats, kept on the Storyteller's device.
 * @param corner The game's info and which of it the board shows now, from the Storyteller's board.
 * @param characters The game's characters, for what the town learns of a death (`votes`).
 * @param rules The game mode and special rules, kept by the game modes feature.
 * @param timer The day timer and how players see it, or nothing when they don't.
 * @param now Where the game is up to, for the players' status line.
 * @param look The board's background, vignette and logo, from the Storyteller's board.
 * @param setupLook What phones show beside Setup, during Setup.
 * @param sound What the room's devices play for the game, never the Storyteller's own.
 */
export function publicProjection(
	game: Game,
	publicTraveller?: (seat: Seat) => boolean,
	layout?: PublicSeatLayout,
	corner?: PublicCorner,
	characters?: CharacterLookup,
	rules: readonly PublicRule[] = [],
	timer?: PublicDayTimer,
	now?: PlayersPhase,
	look?: PublicLook,
	setupLook?: SetupLook,
	sound?: PublicSound
): PublicGameState {
	const drawn = layout && boardLayout(layout);
	const { death, latePlayers } = rulesetOf(game.script);
	const reveals = death.reveal === 'character';
	const unseen = latePlayers.removed === 'exile' && !latePlayers.known;
	// Field by field, so nothing else rides along with it.
	const clock = parsePublicTimer(timer);
	const phase = parsePlayersPhase(now);
	const setup = parseSetupLook(setupLook);
	const heard = parsePublicSound(sound);
	return {
		...(game.storytellerName ? { storytellerName: game.storytellerName } : {}),
		...(drawn ? { layout: drawn } : {}),
		...(corner ? { corner: boardCorner(corner) } : {}),
		...(rules.length ? { rules: rules.map((r) => ({ ...r })) } : {}),
		...(ruleCharacterIds(game).length ? { ruleCharacters: [...ruleCharacterIds(game)] } : {}),
		...(clock ? { timer: clock } : {}),
		...(phase ? { now: phase } : {}),
		...(look ? { look: parsePublicLook(look) } : {}),
		...(setup ? { setupLook: setup } : {}),
		...(heard ? { sound: heard } : {}),
		seats: seatsInOrder(game).map((seat, i) => {
			const view: PublicSeat = {
				seatId: seat.seatId,
				seatNumber: i + 1,
				dead: appearsDead(seat, characters)
			};
			if (seat.playerName !== undefined) view.playerName = seat.playerName;
			if (seat.notInPlay) view.notInPlay = true;
			const stats = statValues(game, seat, 'everyone');
			if (stats) view.stats = stats;
			if (seat.avatar !== undefined) view.avatar = seat.avatar;
			if (seat.frame !== undefined) view.frame = seat.frame;
			// Every seat that looks dead shows a vote the same way, so a Zombuul looks no different.
			const votes =
				view.dead && characters
					? publicVotesWithoutToken(game, seat.seatId, characters)
					: undefined;
			// A game whose dead don't vote (Werewolf) shows neither.
			if (deadVote(game)) {
				if (votes !== undefined) view.votes = votes;
				else if (view.dead) view.ghostVote = seat.ghostVoteUsed ? 'used' : 'unused';
			}
			if (seat.late && unseen) view.late = true;
			if (seat.characterId && publicTraveller?.(seat)) view.traveller = seat.characterId;
			else if (view.dead && seat.characterId && reveals) view.revealed = seat.characterId;
			return view;
		})
	};
}

/**
 * Publishes public state to other devices. Only `PublicGameState` ever crosses this
 * port, so a provider cannot send the grimoire even by mistake.
 */
export interface SyncProvider {
	publish(state: PublicGameState): Promise<void>;
	close(): Promise<void>;
}
