import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game, SeatId } from '#lib/core/model/index.ts';
import { noPhoneSeats, roleGaps, unseenSeats, type RoleGap } from '#lib/core/sync/seat-roles.ts';
import { seatName } from '#lib/features/game/seat-label.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { roomHost } from './host.svelte.ts';
import { noPhoneDraw } from './no-phone-draw.svelte.ts';

const GAP_TEXT = {
	'no-character': 'room.roles.noCharacter',
	withheld: 'room.roles.withheld',
	'no-alignment': 'room.roles.noAlignment',
	'no-phone': 'room.roles.noPhone'
} as const satisfies Record<RoleGap, string>;

/** The seats a phone sits in, connected right now or not. */
function phoneSeats(): Set<SeatId> {
	return new Set(roomHost().members.flatMap((m) => (m.seatId ? [m.seatId] : [])));
}

/**
 * The seats whose player hasn't looked at the character their phone was shown (Trevor's pick,
 * 2026-12-23), for Start game to name. None before Show characters: players who drew their tile
 * on this device have seen theirs.
 */
export function notLooked(game: Game, characters: CharacterLookup): SeatId[] {
	const host = roomHost();
	return host.rolesShown.shownFor === game.gameId
		? unseenSeats(game, characters, phoneSeats(), host.rolesSeen)
		: [];
}

/**
 * Who won't see a character on a phone, and why (Trevor, 2026-10-31: "should show some
 * information if not all seats are filled, or not all players have assigned characters").
 * ShowCharactersDialog says so before anyone is shown theirs; empty, there is nothing to ask.
 */
export function showGaps(
	game: Game,
	characters: CharacterLookup
): { key: string; name: string; text: string }[] {
	return [
		...roleGaps(game, characters, phoneSeats()).map(({ seatId, gaps }) => ({
			key: seatId,
			name: seatName(game, seatId),
			text: gaps.map((gap) => t(GAP_TEXT[gap])).join(' · ')
		})),
		...roomHost().unseatedInGame.flatMap((m) =>
			m.name ? [{ key: m.memberId, name: m.name, text: t('room.noSeat') }] : []
		)
	];
}

/** Whether any player with a character to see has no phone to see it on. */
export function anyNoPhone(game: Game, characters: CharacterLookup): boolean {
	return noPhoneSeats(game, characters, phoneSeats()).length > 0;
}

/**
 * Lets players see their characters: on their phones for the minute, and, for each player
 * with no phone, a tile with their name held on the draw for the usual reveal on this device
 * (Trevor, 2026-11-01: "it should use the normal draw area"). The one way to show them, used
 * by Show characters on Players and on the board's check of the deal, and by Deal on the draw (Trevor, 2026-11-06: Send
 * characters from the draw must showcase the tokens to players with no phone, as the player
 * screen does), so the two can't drift apart.
 *
 * Their tiles stand in name order.
 *
 * `phones` adds seats a phone is taking right now, before the room has told this device.
 * Without `onThisDevice` only the phones show theirs, and the Storyteller stays where they are.
 */
export function showCharacters(
	game: Game,
	characters: CharacterLookup,
	{ phones = [], onThisDevice = true }: { phones?: Iterable<SeatId>; onThisDevice?: boolean } = {}
): void {
	const host = roomHost();
	const seated = new Set([...phoneSeats(), ...phones]);
	// By name, so each player finds theirs quickly (Trevor, 2026-11-06: "it should sort names
	// alphabetically, not random").
	const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
	const noPhone = onThisDevice
		? noPhoneSeats(game, characters, seated).sort((a, b) =>
				byName.compare(seatName(game, a), seatName(game, b))
			)
		: [];
	host.showRoles(game.gameId, true);
	noPhoneDraw.start(game.gameId, noPhone);
	if (!noPhone.length) return;
	const draw = resolve('/game/[gameId]/draw', { gameId: game.gameId });
	if (page.url.pathname !== draw) void goto(draw);
}
