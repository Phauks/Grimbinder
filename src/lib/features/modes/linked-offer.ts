/**
 * Fetching a script a Workshop collection links to and having New game offer it, loaded when one
 * is first chosen (`linked-collections.svelte.ts` lists them).
 */
import { loadScriptText } from '#lib/core/data/index.ts';
import { relaxJson } from '#lib/core/data/relaxed-json.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { offerScript } from '#lib/features/scripts/current-script.svelte.ts';
import type { FetchedScript } from '#lib/features/scripts/fetch-script.ts';
import { ScriptFetchError } from '#lib/features/scripts/script-fetch-error.ts';
import type { LinkedScript } from '#lib/features/scripts/linked-scripts.ts';
import { fetchRemote } from '#lib/features/scripts/remote-previews.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export const fetchLinkedChoice = (script: LinkedScript): Promise<FetchedScript> =>
	fetchRemote({ kind: 'linked', script });

/** Has New game offer a script it has fetched; its choice is then `OFFERED`. */
export async function offerFetched({ text, source }: FetchedScript): Promise<void> {
	const { script } = loadScriptText(relaxJson(text), await loadOfficialData());
	if (!script) throw new ScriptFetchError(t('workshop.notAScript'));
	offerScript(script, source);
}
