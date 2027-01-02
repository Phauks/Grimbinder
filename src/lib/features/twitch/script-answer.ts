/** The streamed game and its script: what !game is answered with in chat, and what the panel lists. */
import type { LoadedScript } from '#lib/core/data/index.ts';
import type { StreamGame } from '#lib/core/stream/stream-protocol.ts';
import { shownScript } from '#lib/features/scripts/shown-script.ts';
import { currentScript } from '#lib/features/scripts/current-script.svelte.ts';
import { scriptShareable, voteShareHash } from '#lib/features/scripts/share-codes.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** Room for the name beside it: a chat message holds 500 characters. */
const LONGEST_LINK = 300;

/**
 * A room makes its game's script this device's current one (room-script.svelte.ts). None in a game
 * played without one, or once another was opened here since.
 */
export function scriptOf(game: StreamGame): LoadedScript | undefined {
	const script = currentScript.current;
	return script && (script.meta.name ?? '') === game.script ? script : undefined;
}

/** What a game played without a board is called. */
export const partyName = (game: StreamGame): string | undefined =>
	game.party === undefined ? undefined : game.party || t('open-table.title');

/** The script's name and a link that opens it; for a game with none its own, and where it is played. */
export async function gameAnswer(game: StreamGame): Promise<string | undefined> {
	const party = partyName(game);
	if (party) return t('twitch.said.script', { name: party, link: `${location.origin}/play` });
	const script = scriptOf(game);
	if (!script) return undefined;
	const { name } = shownScript(script);
	const hash = await voteShareHash(scriptShareable(script, currentScript.saved), LONGEST_LINK);
	return hash ? t('twitch.said.script', { name, link: `${location.origin}/play${hash}` }) : name;
}
