/**
 * Workshop items in the Library (Trevor, 2026-12-17: "If there are dependencies, allow
 * auto-adding them"): Download puts an item, and what it needs, where its kind lives, and
 * this device remembers which version of which item each is, so an item's page can say
 * "In your Library".
 */
import { loadScript } from '#lib/core/data/script.ts';
import { fieldsFromEntry } from '#lib/core/rules/character-builder.ts';
import type { HomebrewEntry } from '#lib/core/rules/setup/script-builder.ts';
import type { WorkshopDownload, WorkshopKind } from '#lib/core/workshop/workshop.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { savedCharacters } from '#lib/features/character-builder/stores.svelte.ts';
import { customModes } from '#lib/features/modes/custom-modes.svelte.ts';
import { customRules } from '#lib/features/modes/custom-rules.svelte.ts';
import {
	chooseScript,
	currentScript,
	recentScripts
} from '#lib/features/scripts/current-script.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/** What this device downloaded: by item id, its version and where it went. */
interface Downloaded {
	kind: WorkshopKind;
	version: number;
	/** The script's id, the mode's or rule's id, or the saved character's id. */
	ref: string;
}

const KEY = 'grim-games:workshop:downloads:v1';

function read(): Record<string, Downloaded> {
	const stored = readStored(KEY);
	return typeof stored === 'object' && stored !== null && !Array.isArray(stored)
		? (stored as Record<string, Downloaded>)
		: {};
}

let downloads = $state.raw<Record<string, Downloaded>>(read());

/** Whether what `entry` points at is still on this device. */
function present(entry: Downloaded): boolean {
	switch (entry.kind) {
		case 'script':
			return recentScripts.list.some((s) => s.scriptId === entry.ref);
		case 'game-mode':
			return customModes.list.some((m) => m.id === entry.ref);
		case 'special-rule':
			return customRules.list.some((r) => r.id === entry.ref);
		case 'character':
			return savedCharacters.get(entry.ref) !== undefined;
		case 'game':
			return false;
	}
}

/** The version of item `id` in the Library, or undefined when it isn't there. */
export function libraryVersion(id: string): number | undefined {
	const entry = downloads[id];
	return entry && present(entry) ? entry.version : undefined;
}

/** Why a downloaded file couldn't be added. */
export class AddError extends Error {}

/** Puts a downloaded item where its kind lives in the Library; where it went. */
async function save(kind: WorkshopKind, download: WorkshopDownload): Promise<string> {
	const data = await loadOfficialData();
	const known = new Set(data.characters.map((c) => c.id as string));
	const { file } = download;
	switch (kind) {
		case 'script': {
			const script = loadScript(file, data).script;
			if (!script) throw new AddError(t('workshop.notAScript'));
			await chooseScript(script, {
				kind: 'workshop',
				id: download.id,
				workshopVersion: download.version
			});
			const saved = currentScript.saved;
			if (!saved) throw new AddError(t('workshop.downloadFailed'));
			return saved.scriptId;
		}
		case 'game-mode': {
			const added = customModes.add(JSON.stringify(file), known);
			if (!added.ok) throw new AddError(added.issues[0]);
			return added.mode.id;
		}
		case 'special-rule': {
			const added = customRules.add(file, known);
			if (!added.ok) throw new AddError(added.issues[0]);
			return added.rule.id;
		}
		case 'character':
			return savedCharacters.save(fieldsFromEntry(file as HomebrewEntry));
		case 'game':
			throw new AddError(t('workshop.gamesLater'));
	}
}

/** Downloads one item into the Library and remembers it. */
export async function addDownload(kind: WorkshopKind, download: WorkshopDownload): Promise<void> {
	const ref = await save(kind, download);
	downloads = { ...downloads, [download.id]: { kind, version: download.version, ref } };
	// Storage blocked: the item is still added; its page just won't remember it.
	writeStored(KEY, downloads);
}
