import { mount, tick, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { groupedSections, settingsSections } from './registry.ts';
import { settingsIndex } from './settings-index.svelte.ts';
import { readSettings } from './settings-search-dom.ts';
import type { SettingEntry } from './settings-search.ts';

let stop: (() => void) | undefined;
afterEach(() => stop?.());

/** Every setting, its section drawn whole on the page, as Settings draws it. */
async function drawnWhole(): Promise<SettingEntry[]> {
	const entries: SettingEntry[] = [];
	for (const section of groupedSections(settingsSections()).flatMap((group) => group.sections)) {
		const host = document.createElement('div');
		const target = document.createElement('div');
		target.dataset.section = section.id;
		host.append(target);
		document.body.append(host);
		const drawn = mount(section.component, { target, props: section.props });
		await tick();
		entries.push(...readSettings(host));
		await unmount(drawn);
		host.remove();
	}
	return entries;
}

it('reads every setting as Settings shows it, without drawing any on the page', async () => {
	const onPage: Element[] = [];
	const watch = new MutationObserver((changes) => {
		for (const node of changes.flatMap((change) => [...change.addedNodes]))
			// A closed menu leaves only an anchor there, a comment.
			if (node instanceof Element) onPage.push(node);
	});
	watch.observe(document.body, { childList: true, subtree: true });
	stop = $effect.root(() => {
		$effect(() => settingsIndex.refresh());
	});
	// Read again once the app's own game is here, with its tab.
	await vi.waitFor(
		() =>
			expect(settingsIndex.entries?.some(({ section }) => section.startsWith('game-'))).toBe(true),
		{ timeout: 10_000 }
	);
	watch.disconnect();
	expect(onPage).toEqual([]);

	const whole = await drawnWhole();
	expect(whole.length).toBeGreaterThan(50);
	expect(settingsIndex.entries?.map((entry) => ({ ...entry, sectionLabel: '' }))).toEqual(whole);
});
