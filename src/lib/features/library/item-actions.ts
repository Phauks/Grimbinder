import { getContext, setContext } from 'svelte';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { MenuEntry } from '#lib/ui/primitives/Menu.svelte';

/**
 * What can be done with a Library item, in words (Trevor, 2026-12-23: he picked one main button,
 * Edit, and the rest under ⋯, on the open item and on every row alike). Each kind's pane says
 * them once: `ItemPane` draws them over the open item, and the row's ⋯ lists the same ones.
 */
export interface ItemActions {
	/** The one thing the item is for: Play, Use on the board. The brass button. */
	main?: MenuEntry;
	/** Opens it where it is made or changed. */
	edit?: MenuEntry;
	/** Everything else, Delete last. */
	more: MenuEntry[];
}

const ROW_MENU = Symbol('library-row-menu');
type Report = (actions: ItemActions) => void;

/**
 * Panes under this only tell their actions, for a row's ⋯, and keep their dialogs (Publish,
 * Delete, ...) to open from it; the item itself isn't shown.
 */
export const setRowMenu = (report: Report): void => void setContext(ROW_MENU, report);
/** Told an item's actions, when its pane is there for a row's ⋯ only. */
export const rowMenu = (): Report | undefined => getContext<Report | undefined>(ROW_MENU);

/**
 * A row's ⋯: the open item's own actions, then its folder and tags before Delete. Submit feedback
 * stays with the open item, whose script goes with it.
 */
export function rowEntries(open: MenuEntry, actions: ItemActions, labels: MenuEntry): MenuEntry[] {
	const more = actions.more.filter(({ value }) => value !== 'delete' && value !== 'report');
	const last = actions.more.filter((entry) => entry.value === 'delete');
	return [open, actions.main, actions.edit, ...more, labels, ...last].filter(
		(entry) => entry !== undefined
	);
}

/** The actions most kinds have, each with its one icon and wording. */
const ENTRIES = {
	open: 'openItem',
	play: 'quickPlay',
	edit: 'edit',
	inspect: 'info',
	// Edit and Rename are both the pencil (Trevor, 2026-10-23: "should always be pencil").
	rename: 'edit',
	labels: 'folder',
	move: 'move',
	print: 'print',
	share: 'share',
	download: 'download',
	table: 'download',
	publish: 'publish',
	languages: 'language',
	changeKind: 'changeKind',
	delete: 'remove'
} as const satisfies Record<string, IconSlot>;

export function entry(
	action: keyof typeof ENTRIES,
	onSelect: () => void,
	disabled = false
): MenuEntry {
	return {
		value: action,
		label: t(`library.action.${action}`),
		icon: ENTRIES[action],
		disabled,
		onSelect
	};
}

/** Languages, on every kind that can be published: its page has the item's words side by side. */
export const languagesEntry = (key: string, disabled = false): MenuEntry =>
	entry(
		'languages',
		() => {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved; only the hash is added
			void goto(`${resolve('/library/languages')}#item=${encodeURIComponent(key)}`);
		},
		disabled
	);
