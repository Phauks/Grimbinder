/**
 * The Workshop collections in the Library that link to scripts, as New game's Collection menu
 * offers them beside Starter (Trevor, 2026-12-24). A script in one loads from its own site when
 * chosen, then is the one New game offers without saving it (`offerScript`), so looking through a
 * collection never fills the Library.
 */
import { loadScriptText } from '#lib/core/data/index.ts';
import { relaxJson } from '#lib/core/data/relaxed-json.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import {
	offerScript,
	QUICK_PLAY_ID,
	quickPlayScript
} from '#lib/features/scripts/current-script.svelte.ts';
import { ScriptFetchError, type FetchedScript } from '#lib/features/scripts/fetch-script.ts';
import { isFromLink, linkedScripts } from '#lib/features/scripts/linked-scripts.ts';
import { fetchRemote } from '#lib/features/scripts/remote-previews.svelte.ts';
import { bundles, type Bundle } from '#lib/features/workshop/bundles.svelte.ts';
import { libraryVersion } from '#lib/features/workshop/workshop-library.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { ScriptChoice, ScriptChoiceOption } from './script-choices.svelte.ts';

/** The one New game offers without saving it. */
export const OFFERED: ScriptChoice = `recent:${QUICK_PLAY_ID}`;

const PREFIX = 'linked:';

export const linkedCollectionValue = (bundle: Bundle): string => `${PREFIX}${bundle.id}`;

/** The Library's collections that link to scripts. */
export const linkedCollections = (): Bundle[] => bundles.list.filter((b) => b.scripts?.length);

export const linkedCollection = (value: string): Bundle | undefined =>
	linkedCollections().find((bundle) => linkedCollectionValue(bundle) === value);

function scriptsOf(bundle: Bundle) {
	const { item } = bundle;
	const version = item === undefined ? undefined : libraryVersion(item);
	return linkedScripts(
		bundle,
		item === undefined || version === undefined ? undefined : { item, version }
	);
}

const choiceOf = (bundle: Bundle, link: string): ScriptChoice =>
	`${linkedCollectionValue(bundle)}:${link}`;

/** A collection's scripts; the one New game offers now is `OFFERED`, and the rest load first. */
export function linkedOptions(bundle: Bundle): ScriptChoiceOption[] {
	const offered = quickPlayScript.saved?.source;
	return scriptsOf(bundle).map(({ name, link, author }) => ({
		value: offered && isFromLink(offered, link) ? OFFERED : choiceOf(bundle, link),
		label: name,
		...(author ? { author } : {})
	}));
}

/** The linked script a choice still to load names. */
export const linkedChoice = (choice: ScriptChoice) =>
	choice.startsWith(PREFIX)
		? linkedCollections().flatMap((bundle) =>
				scriptsOf(bundle).filter(({ link }) => choiceOf(bundle, link) === choice)
			)[0]
		: undefined;

/** Has New game offer a script it has fetched; its choice is then `OFFERED`. */
export async function offerFetched({ text, source }: FetchedScript): Promise<void> {
	const { script } = loadScriptText(relaxJson(text), await loadOfficialData());
	if (!script) throw new ScriptFetchError(t('workshop.notAScript'));
	offerScript(script, source);
}

export const fetchLinkedChoice = (
	script: NonNullable<ReturnType<typeof linkedChoice>>
): Promise<FetchedScript> => fetchRemote({ kind: 'linked', script });
