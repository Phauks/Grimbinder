import type { Layer } from '#lib/core/backgrounds/layers.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { ShownFlags } from '#lib/core/profile/flags.ts';
import type { PlanMark } from '#lib/core/profile/plan-mark.ts';
import type { ProfileWords } from '#lib/core/profile/index.ts';
import { followedSeats as followedNow } from '#lib/core/sync/room-follow.ts';
import { roomImagePath } from '#lib/core/sync/room-images.ts';
import { wordsOf } from '#lib/core/sync/room-look.ts';
import { roomHost } from '#lib/features/room/host.svelte.ts';
import type {
	GameOver,
	NominationVoteView,
	SecretChoiceView,
	SharedGrimoire
} from '#lib/core/sync/room.ts';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
import type { PlayersPhase } from '#lib/core/rules/game-phase.ts';
import type { PublicBlock, PublicHistory } from '#lib/core/sync/public-history.ts';
import type {
	PublicCorner,
	PublicStoryteller,
	PublicLook,
	PublicSeat,
	PublicSeatLayout
} from '#lib/core/sync/public-projection.ts';

/**
 * The town as the table knows it, given to PlayerGrim by the Storyteller's board (Trevor,
 * 2026-10-23: the board's Script shows every screen a player has) or by Public Town; a phone
 * reads its room instead.
 */
export interface PlayerGrimTown {
	seats: readonly PublicSeat[];
	/** The game so far as the town saw it, for the pane's History. */
	history?: PublicHistory;
	/** Where the game is up to (`PublicGameState.now`): the stage a note is written in. */
	now?: PlayersPhase;
	layout?: PublicSeatLayout;
	storytellerName?: string;
	storyteller?: PublicStoryteller;
	corner?: PublicCorner;
	/** The board's background, as it shares it with every grim of the game. */
	look?: PublicLook;
	/** The board's own picture, on the Storyteller's device; else the room's (pictureRoom). */
	picture?: Blob;
	/** Its own layers there, likewise. */
	layers?: readonly Layer[];
	pictureRoom?: string;
	/** Where the guesses and seat notes are kept; a display keeps none. */
	guessKey?: string;
	/** The room's code for the corner, where it isn't this device's own room. */
	roomCode?: string;
	/** Each seat's player's picture (2026-10-27); else, on the board, this device's room's. */
	pictures?: Partial<Record<string, string>>;
	/** Each seat's player's tag-line and details (2026-11-01); else, on the board, its room's. */
	profiles?: Partial<Record<string, ProfileWords>>;
	/** The seats someone watching follows (plan M235). */
	followed?: readonly SeatId[];
	/** Who is on the block today. */
	block?: PublicBlock;
	/** The vote on a nomination, as the whole table sees it. */
	vote?: NominationVoteView;
	/** Players choosing in secret, as the whole table sees it. */
	secretChoice?: SecretChoiceView;
	/**
	 * The finished grimoire the Storyteller shared (Share grim, R5), as the room sent it to
	 * phones, how the game ended and the room holding its background; a phone reads its room's.
	 */
	final?: { grimoire: SharedGrimoire; ended?: Omit<GameOver, 'gameId'>; room?: string };
}

/** A grimoire shown whole on the Grim tab; `live`: Grim view's, as the game goes on. */
type SharedOnGrim = NonNullable<PlayerGrimTown['final']> & { live?: true };

/**
 * The whole grimoire the Grim tab shows: the finished one (Share grim, R5) the Storyteller's
 * board hands its player view (Trevor, 2026-10-30), else the one this phone's room sent, else
 * Grim view's, live, while the Storyteller gives this phone it (2026-11-16).
 */
export function finalGrimoireOf(
	town: PlayerGrimTown | undefined,
	player: RoomPlayer | undefined,
	room: string | undefined
): SharedOnGrim | undefined {
	if (town) return town.final;
	const sent = player?.revealed;
	if (sent) return { grimoire: sent.grimoire, ended: player?.view?.ended, room };
	const live = player?.grimView;
	return live && { grimoire: live, room, live: true };
}

/** Whose town a grim draws: the Storyteller's or Public Town's, or this phone's room. */
export interface GrimSource {
	town: PlayerGrimTown | undefined;
	player: RoomPlayer | undefined;
	code: string | undefined;
	display: boolean;
}

/** The seats someone watching follows, as everyone in the room is told. */
export function followedSeats({ town, player }: GrimSource): readonly SeatId[] {
	return (town ? town.followed : followedNow(player?.view?.follows ?? [])) ?? [];
}

/** A seat's player's picture: the room's, or on the Storyteller's board this device's own room's. */
export function seatPicture(
	{ town, player, code, display }: GrimSource,
	seatId: SeatId
): string | undefined {
	const hash = (town ? town.pictures : player?.view?.pictures)?.[seatId];
	const room = town ? town.roomCode : code;
	if (hash && room) return roomImagePath(room, hash);
	return town && !town.roomCode && !display ? roomHost().pictureOf(seatId) : undefined;
}

/**
 * What a seat's player says about themselves: their tag-line and details, from wherever their
 * picture comes (2026-11-01), and their flags and mark, which only the people playing have
 * (core/sync/room-flags.ts), so none on a display or in another room's town. `pronouns` are the
 * ones under the name on the seat: for the people playing and on Public Town (Trevor,
 * 2026-12-31), not for a spectator, who finds them in the profile.
 */
export function seatProfile(
	{ town, player, display }: GrimSource,
	seatId: SeatId
): { words?: ProfileWords; pronouns?: string; flags?: ShownFlags; mark?: PlanMark } {
	if (!town) {
		const words = player?.view?.profiles?.[seatId];
		return {
			words,
			pronouns: player?.view?.me.seatId ? words?.pronouns : undefined,
			flags: player?.view?.flags?.seats[seatId],
			mark: player?.view?.marks?.seats[seatId]
		};
	}
	const sent = town.profiles?.[seatId];
	if (town.roomCode || display) return { words: sent, pronouns: sent?.pronouns };
	const member = roomHost().members.find((m) => m.seatId === seatId);
	const words = sent ?? (member && wordsOf(member));
	return { words, pronouns: words?.pronouns, flags: member?.flags, mark: member?.mark };
}
