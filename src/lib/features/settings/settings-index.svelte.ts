/**
 * Every setting, read from the sections themselves, so a search's result is always what Settings
 * shows, in the language in use. The sections are drawn off the page, one at a time while the
 * browser has nothing else to do, and without their controls, so typing in a search never waits
 * for them (Trevor, 2027-01-02: "search pauses after first character"). What was read is kept
 * for the next search while it is read again.
 */
import { mount, tick, unmount } from 'svelte';
import { locale, say } from '#lib/i18n/locale.svelte.ts';
import { NAMES_ONLY } from '#lib/ui/settings/names-only.ts';
import { whenIdle } from '#lib/ui/when-idle.ts';
import {
	groupedSections,
	sectionLabel,
	settingsSections,
	type SettingsSection
} from './registry.ts';
import './sections/index.ts';
import type { SettingEntry } from './settings-search.ts';
import { readSettings } from './settings-search-dom.ts';

/** The longest a section waits for a quiet moment, and the wait where the browser can't say. */
const IDLE = { within: 200, fallback: 20 };

class SettingsIndex {
	#read = $state.raw<{ language: string; entries: readonly SettingEntry[] }>();
	/** The newest reading; an older one still under way stops. */
	#run = 0;

	/** Undefined until they are read, and after a language change until they are read again. */
	get entries(): readonly SettingEntry[] | undefined {
		return this.#read?.language === locale.current ? this.#read.entries : undefined;
	}

	/** Reads them all. Called in an effect, it runs again when the language or the games change. */
	refresh(): void {
		const sections = groupedSections(settingsSections()).flatMap((group) => group.sections);
		void this.#readAll(sections, locale.current, ++this.#run);
	}

	async #readAll(
		sections: readonly SettingsSection[],
		language: string,
		run: number
	): Promise<void> {
		const entries: SettingEntry[] = [];
		for (const section of sections) {
			await new Promise<void>((resolve) => void whenIdle(resolve, IDLE));
			if (run !== this.#run) return;
			entries.push(...(await readSection(section)));
		}
		if (run === this.#run) this.#read = { language, entries };
	}
}

async function readSection(section: SettingsSection): Promise<SettingEntry[]> {
	// Never on the page, so nothing on it is styled or laid out again.
	const host = document.createElement('div');
	const target = document.createElement('div');
	target.dataset.section = section.id;
	target.dataset.sectionLabel = sectionLabel(section.label, say);
	host.append(target);
	const drawn = mount(section.component, { target, props: section.props, context: NAMES_ONLY });
	try {
		await tick();
		return readSettings(host);
	} finally {
		void unmount(drawn);
	}
}

export const settingsIndex = new SettingsIndex();
