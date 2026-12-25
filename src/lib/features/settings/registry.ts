import type { Component } from 'svelte';
import type { Message } from '#lib/i18n/catalog.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/**
 * Settings sections. Any feature can add its own section by calling
 * `registerSettingsSection` when its module loads; the settings modal lists whatever is
 * registered, so adding a section never touches the modal. Build the section's body from
 * the generic rows in `#lib/ui/settings` (SettingRow, SettingChoice, SettingSelect,
 * SettingToggle) so every section looks and behaves the same.
 */
export interface SettingsSection {
	id: string;
	/**
	 * The sidebar and heading text: a catalog message such as `{ key: 'player.settingsTitle' }`,
	 * so it follows the interface language. A plain string is shown as it is (not translated).
	 */
	label: string | Message;
	icon: IconSlot;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- drawn with `props`, whatever they are
	component: Component<any>;
	/** What the component is drawn with, such as a game's tab's game. */
	props?: Record<string, unknown>;
	/** Optional control shown beside the section heading, such as Diagnostics' Refresh icon. */
	headingAction?: Component;
	/**
	 * Puts every setting in this section back to its default, and only those (Trevor,
	 * 2026-10-18); gives the section a reset icon in its heading row, confirmed first.
	 */
	reset?: () => void;
	/**
	 * Which part of the list it is under (Trevor, 2026-12-18: "add sub-sections to separate game
	 * settings from application settings"): the app's own, or the games'. App when left out.
	 */
	group?: SettingsGroup;
	/** Position in the sidebar, low first. Built-ins use 10, 20, 30 ... and 90 for Reset settings. */
	order: number;
}

/** The parts of Settings' list, in the order they show. */
export const SETTINGS_GROUPS = ['app', 'games'] as const;
export type SettingsGroup = (typeof SETTINGS_GROUPS)[number];

let sections: SettingsSection[] = [];

/** Adds a section, or replaces the one with the same id. */
export function registerSettingsSection(section: SettingsSection): void {
	sections = [...sections.filter((s) => s.id !== section.id), section].sort(
		(a, b) => a.order - b.order
	);
}

let lists: (() => SettingsSection[])[] = [];

/** Sections that come and go, such as a tab for each game in the Library, read when shown. */
export function registerSettingsSections(list: () => SettingsSection[]): void {
	lists = [...lists, list];
}

/** A section label as text, using `say` (from locale.svelte.ts) for catalog messages. */
export function sectionLabel(
	label: SettingsSection['label'],
	say: (message: Message) => string
): string {
	return typeof label === 'string' ? label : say(label);
}

export function settingsSections(): readonly SettingsSection[] {
	return [...sections, ...lists.flatMap((list) => list())].sort((a, b) => a.order - b.order);
}

/** The sections in the list's order: each group's in turn, each in its own order. */
export function groupedSections(
	list: readonly SettingsSection[]
): { group: SettingsGroup; sections: SettingsSection[] }[] {
	return SETTINGS_GROUPS.map((group) => ({
		group,
		sections: list.filter((s) => (s.group ?? 'app') === group)
	})).filter((g) => g.sections.length > 0);
}

let headerButtons: Component[] = [];

/**
 * A button in Settings' header, beside the X, that opens something of its own: the player's
 * Profile (Trevor, 2026-10-27: "next to x button"; its own dialog since 2026-11-15).
 */
export function registerSettingsHeaderButton(button: Component): void {
	if (!headerButtons.includes(button)) headerButtons = [...headerButtons, button];
}

export function settingsHeaderButtons(): readonly Component[] {
	return headerButtons;
}
