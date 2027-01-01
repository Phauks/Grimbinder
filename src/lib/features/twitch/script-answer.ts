/** The streamed game's script: what !script is answered with in chat, and what the panel lists. */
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

/** The script's name and a link that opens it. */
export async function scriptAnswer(game: StreamGame): Promise<string | undefined> {
	const script = scriptOf(game);
	if (!script) return undefined;
	const { name } = shownScript(script);
	const hash = await voteShareHash(scriptShareable(script, currentScript.saved), LONGEST_LINK);
	return hash ? t('twitch.said.script', { name, link: `${location.origin}/play${hash}` }) : name;
}
