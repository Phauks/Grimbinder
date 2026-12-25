/** What a column of `DataTable` is: its header, its width, how it filters and where it shows. */
import type { FilterKind, FilterValue } from './column-filter.ts';

interface ColumnBase<K extends string> {
	id: K;
	label: string;
	/** A CSS grid track. Fixed widths keep columns the same whichever rows are drawn. */
	width?: string;
	sortable?: boolean;
	/** With `filterable`: its own filter is set (Filters says so). */
	filtered?: boolean;
	/** With `value`: the filter to use instead of the one its values suggest. */
	filterKind?: FilterKind;
	/** The rows' first cell: a row header (`th scope="row"`), always built. */
	rowHeader?: boolean;
	align?: 'start' | 'end';
	/** The header shows no visible label (it stays the accessible name). */
	hideLabel?: boolean;
	/** `narrow="hide"`: dropped on a narrow table; Filters keeps its filter. */
	wide?: boolean;
	/** `wide`, and also dropped on a medium table (under 57rem, e.g. Search on a tablet). */
	wider?: boolean;
	/** The cell has no padding: its content (a full-size button) fills it. */
	flush?: boolean;
	/** `narrow="stack"`: stays on the row's first line, beside the row header, unlabelled. */
	stackHead?: boolean;
	/**
	 * `narrow="hide"`: a narrow table gives the first column the row's whole first line and
	 * puts the `secondLine` columns side by side on a second line under it (Trevor,
	 * 2026-10-19: Search's names were cut to three letters on a phone). Set it on every
	 * column a narrow table keeps but the first.
	 */
	secondLine?: boolean;
	/** With `resizeKey`: this column keeps its width (no drag handle). */
	fixed?: boolean;
	/** With `resizeKey`: the narrowest it can be dragged, in --u (default MIN_WIDTH). */
	minWidth?: number;
	/** Can't be hidden from the Columns list (a row's own controls, such as a tick box). */
	alwaysShown?: boolean;
	/** The last column, a tap target wide and `hideLabel`: the header's tools stand over it. */
	underTools?: boolean;
}

/**
 * Every column filters (Trevor, 2026-10-18: all columns get the same filter and search).
 * Most give a plain `value` per row and the table builds the filter (column-filter.ts); a
 * column with its own filter sets `filterable` and the table's `filter` snippet draws it;
 * a column with no filter says why in `noFilter`.
 */
export type DataColumn<K extends string = string, T = unknown> = ColumnBase<K> &
	(
		| { value(row: T): FilterValue; filterable?: never; noFilter?: never }
		| { filterable: true; value?: never; noFilter?: never }
		| { noFilter: string; value?: never; filterable?: never }
	);
