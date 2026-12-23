/**
 * The Scripts page table's columns (`ScriptPicker.svelte`); its rows are in `picker-rows.ts`.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import type { DataColumn } from '#lib/ui/table/DataTable.svelte';
import { filterCount } from './botcscripts-api.ts';
import type { SortColumn } from './picker-rows.ts';
import type { ScriptListing } from './script-providers.ts';
import type { BotcFilters } from './script-search.svelte.ts';
import type { PickerRow } from './picker-rows.ts';

/** A row's Source, as the table and details name it. */
export function rowSourceLabel(row: Pick<PickerRow, 'source' | 'sourceName'>): string {
	return row.sourceName ?? t(`scripts.sourceLabel.${row.source}`);
}

/**
 * Name, Author, Source, Type and a character count for every source; Likes and No. while
 * BotC Scripts is on, the one source that has them (Trevor, 2026-10-17). Source, Chars, Likes
 * and No. give way on phones (Likes and No. already on a tablet), and their filters move
 * into the Name header. On phones each row is two lines: the name across the whole row, then
 * Author and Type under it (Trevor, 2026-10-19).
 */
export function pickerColumns(
	searchingBotc: boolean,
	botcFilters: BotcFilters
): DataColumn<SortColumn, ScriptListing>[] {
	const characterFilters = filterCount({ ...botcFilters, term: '', type: '', author: '' });
	return [
		{
			id: 'name',
			label: t('scripts.column.name'),
			sortable: true,
			flush: true,
			width: 'minmax(8rem, 3fr)',
			noFilter: 'The search box above the table searches names.'
		},
		{
			id: 'author',
			label: t('scripts.column.author'),
			sortable: true,
			width: 'minmax(5rem, 2fr)',
			secondLine: true,
			filterable: true,
			filtered: botcFilters.author !== ''
		},
		{
			id: 'source',
			label: t('scripts.column.source'),
			sortable: true,
			// Gives way on phones like Chars; the details name the source.
			wide: true,
			width: 'minmax(6rem, 1.4fr)',
			value: (l) => rowSourceLabel(l.row)
		},
		{
			id: 'kind',
			label: t('scripts.column.type'),
			sortable: true,
			width: '5.5rem',
			secondLine: true,
			filterable: true,
			filtered: botcFilters.type !== ''
		},
		{
			id: 'characters',
			label: t('scripts.column.characters'),
			sortable: true,
			align: 'end',
			wide: true,
			width: '4.5rem',
			filterable: true,
			filtered: characterFilters > 0
		},
		...(searchingBotc
			? ([
					{
						id: 'likes',
						label: t('scripts.column.likes'),
						sortable: true,
						wider: true,
						align: 'end',
						width: '4.5rem',
						value: (l) => l.row.likes ?? 0
					},
					{
						id: 'number',
						label: t('scripts.column.number'),
						sortable: true,
						wider: true,
						align: 'end',
						width: '4.5rem',
						value: (l) => l.row.number
					}
				] satisfies DataColumn<SortColumn, ScriptListing>[])
			: [])
	];
}
