import { t } from '#lib/i18n/locale.svelte.ts';
import type { DataColumn } from '#lib/ui/table/DataTable.svelte';
import type { ColumnId, Row, RowKind } from './LibraryCell.svelte';

/** What the columns say about a row, from the Library's folders and tags. */
interface RowWords {
	kindName: (kind: RowKind) => string;
	folderOf: (row: Row) => string;
	tagsOf: (row: Row) => string[];
}

/**
 * The Library's columns, each with the shared table's built-in filter (Trevor, 2026-10-18: every
 * column filters), then the row's own ⋯.
 */
export const libraryColumns = ({
	kindName,
	folderOf,
	tagsOf
}: RowWords): DataColumn<ColumnId, Row>[] => [
	{
		id: 'name',
		width: 'minmax(0, 36fr)',
		label: t('library.column.name'),
		sortable: true,
		flush: true,
		value: (row) => row.name
	},
	{
		id: 'kind',
		label: t('library.column.kind'),
		sortable: true,
		wide: true,
		width: 'minmax(0, 16fr)',
		value: (row) => kindName(row.kind)
	},
	{
		id: 'folder',
		label: t('library.column.folder'),
		sortable: true,
		wide: true,
		width: 'minmax(0, 24fr)',
		value: folderOf
	},
	{
		id: 'tags',
		label: t('library.column.tags'),
		sortable: true,
		wide: true,
		width: 'minmax(0, 24fr)',
		value: tagsOf
	},
	{
		id: 'more',
		label: t('common.morePageActions'),
		hideLabel: true,
		flush: true,
		fixed: true,
		alwaysShown: true,
		underTools: true,
		width: 'var(--tap-target)',
		noFilter: 'the row’s own actions'
	}
];
