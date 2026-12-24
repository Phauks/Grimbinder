import { account } from '#lib/features/account/account.svelte.ts';
import { profileScripts } from '#lib/features/account/profile-scripts.svelte.ts';
import { libraryKey } from '#lib/features/library/library-labels.ts';
import { libraryLabels } from '#lib/features/library/library-labels.svelte.ts';
import { forgetScript } from '#lib/features/scripts/current-script.svelte.ts';
import { keptUnder } from '#lib/features/workshop/workshop-downloads.svelte.ts';
import { sameScript, type SavedScript } from '#lib/features/scripts/saved-scripts.ts';

/**
 * After saving a new version of a script made in the builder: the old version goes, and its
 * Library folder, tags, languages and Workshop item move to the new one. Labels are keyed by the script's JSON
 * (`libraryKey`), so without the move an edit would leave them behind. The account's copy
 * of the old version goes too, so a signed-in Library doesn't list both.
 */
async function replaceBuilt(old: SavedScript, saved: SavedScript): Promise<void> {
	const from = libraryKey(old);
	const to = libraryKey(saved);
	keptUnder(from, to, true);
	if (from !== to) {
		const labels = libraryLabels.for(from);
		const kept = libraryLabels.for(to);
		if (labels.folder && !kept.folder) libraryLabels.setFolder(to, labels.folder);
		for (const tag of labels.tags) if (!kept.tags.includes(tag)) libraryLabels.toggleTag(to, tag);
		libraryLabels.setFolder(from, undefined);
		for (const tag of labels.tags) libraryLabels.toggleTag(from, tag);
	}
	await forgetScript(old.scriptId);
	if (!account.user) return;
	for (const entry of profileScripts.list) {
		if (sameScript({ json: entry.script.json }, old)) await profileScripts.remove(entry);
	}
}

/**
 * After the builder saved `old`'s script as `saved`: one made here is replaced by its new
 * version, unless saved as a new script; one opened from elsewhere is kept. Either way the new
 * one has what was translated of the old.
 */
export async function savedFrom(old: SavedScript, saved: SavedScript, asNew: boolean) {
	if (old.scriptId === saved.scriptId) return;
	if (!asNew && old.source.kind === 'built') await replaceBuilt(old, saved);
	else keptUnder(libraryKey(old), libraryKey(saved), false);
}
