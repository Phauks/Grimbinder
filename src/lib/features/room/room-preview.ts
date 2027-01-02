/**
 * Which game a typed room code opens, before the phone joins (Trevor, 2026-10-19). Asks the
 * Worker (`GET /api/room/<code>`, the code in the path, never a query string) and turns
 * what it says into what the Join game page shows.
 */
import { authorLogo } from '#lib/core/data/index.ts';
import type { JoinTerms, RoomPreview } from '#lib/core/sync/room.ts';
import type { SlowTerms } from '#lib/core/sync/slow-game.ts';
import { REMOVED_PROBE_HEADER } from '#lib/core/sync/room-removed.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export interface GamePreview {
	name: string;
	author?: string;
	logo?: string;
	storyteller?: string;
	seats?: number;
	seated?: number;
	/** Whoever streams the game live; empty when they gave no name. */
	streamedBy?: string;
	/** The Storyteller removed this phone from the game (plan J37): joining is turned away. */
	removed?: boolean;
	/** A game in Public games with rules to accept, or recorded, before joining. */
	joinRules?: JoinTerms;
}

/** `undefined` when no open room has the code. Throws when the Worker can't be reached. */
export async function fetchRoomPreview(
	code: string,
	signal?: AbortSignal,
	removedProbe?: string
): Promise<GamePreview | undefined> {
	const headers = removedProbe ? { [REMOVED_PROBE_HEADER]: removedProbe } : undefined;
	const response = await fetchWithTimeout(`/api/room/${code}`, { signal, headers });
	if (!response.ok) throw new Error(`Room lookup failed: ${response.status}`);
	return toGamePreview((await response.json()) as RoomPreview);
}

export function toGamePreview(preview: RoomPreview): GamePreview | undefined {
	if (!preview.open) return undefined;
	const script = preview.script;
	const game: GamePreview = { name: script?.name ?? '' };
	if (script?.author) game.author = script.author;
	const logo = authorLogo(script?.logo);
	if (logo) game.logo = logo;
	if (preview.storyteller) game.storyteller = preview.storyteller;
	if (preview.seats !== undefined) {
		game.seats = preview.seats;
		game.seated = preview.seated ?? 0;
	}
	if (preview.removed) game.removed = true;
	if (preview.joinRules) game.joinRules = preview.joinRules;
	if (preview.streamedBy !== undefined) game.streamedBy = preview.streamedBy;
	return game;
}

/** What a slow game keeps, for a newcomer to agree to before joining; empty at the usual pace. */
export function slowTerms(game: GamePreview | undefined): SlowTerms {
	const { slow, standIn } = game?.joinRules ?? {};
	return { ...(slow && { slow }), ...(standIn && { standIn }) };
}

/** Who streams the game live, as the screens before joining say it. */
export const streamedText = (name: string): string =>
	name ? t('stream.by', { name }) : t('stream.byNobody');
