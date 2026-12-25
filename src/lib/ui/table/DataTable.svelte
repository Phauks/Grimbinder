<script lang="ts" module>
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { rootFontPx } from '#lib/ui/root-font.svelte.ts';
	import type { FilterKind, FilterValue } from '#lib/ui/table/column-filter.ts';

	export type SortDirection = 'ascending' | 'descending';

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

	export interface DataSort<K extends string = string> {
		column: K;
		direction: SortDirection;
	}
</script>

<script lang="ts" generics="T, K extends string">
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import { near } from '#lib/ui/near.ts';
	import {
		applyFilters,
		isActive,
		type ColumnFilter,
		type FilterValue as Value
	} from '#lib/ui/table/column-filter.ts';
	import { HiddenColumns, TableWidths } from '#lib/ui/table/column-widths.svelte.ts';
	import { rowTap } from './row-tap.ts';
	import TableTools from '#lib/ui/table/TableTools.svelte';
	import { MAX_WIDTH, columnTrack } from '#lib/ui/table/column-widths.ts';
	import { RowPaging } from '#lib/ui/table/row-paging.svelte.ts';
	import { ColumnResize, minWidthOf } from '#lib/ui/table/column-resize.svelte.ts';

	interface Props {
		/** The table's accessible name. */
		label: string;
		columns: readonly DataColumn<K, NoInfer<T>>[];
		/** Already filtered and sorted (the pure functions live with each feature's data). */
		rows: readonly T[];
		key: (row: T) => string;
		cell: Snippet<[T, DataColumn<K, T>]>;
		sort?: DataSort<K>;
		onSort?: (column: K) => void;
		/** Columns' own filters (`filterable`), in the Filters panel; `close` shuts it. */
		filter?: Snippet<[DataColumn<K, T>, () => void]>;
		/** The filters the table builds for `value` columns, by column. */
		columnFilters?: Partial<Record<K, ColumnFilter>>;
		/** Told how many rows are left after those filters, whenever it changes. */
		oncount?: (count: number) => void;
		/** Told the rows left after those filters, in order (the Characters page's opponents). */
		onrows?: (rows: readonly T[]) => void;
		/**
		 * People can hide columns (Trevor, 2026-10-18); the choice is remembered on this device
		 * under this name. Defaults to `resizeKey`; without either it lasts until reload.
		 */
		hideKey?: string;
		/**
		 * Narrow tables (under 40rem): `stack` turns each row into a block of labelled fields;
		 * `hide` drops the `wide` columns.
		 */
		narrow?: 'stack' | 'hide';
		/** `content`: as wide as its columns, scrolling sideways in its box; `container`: fits. */
		fit?: 'content' | 'container';
		/** Fills its parent's height and scrolls rows under a sticky header. */
		fill?: boolean;
		/** Builds a row's cells when it first comes near the screen (near.ts); they then stay. */
		lazy?: boolean;
		/** A row's height before it is drawn: rows off screen skip layout and paint. */
		rowEstimate?: string;
		/** The same for a narrow table's two-line rows (`secondLine`); one line more by default. */
		twoLineRowEstimate?: string;
		rowAttrs?: (row: T) => Record<string, string | undefined>;
		/** Marks a row as the chosen one (e.g. the current script). */
		rowSelected?: (row: T) => boolean;
		/** What the table has none of, when it has no rows; no icon while they load or can't. */
		none: { icon?: IconSlot; text: string };
		/**
		 * Its rows are on their way, in words for screen readers: while there are none, soft bars
		 * hold their shape under the header in place of `none`.
		 */
		waiting?: string;
		/** With `waiting`: a cell's bars, where one bar isn't the shape of its content. */
		waitingCell?: Snippet<[column: DataColumn<K, T>, row: number]>;
		testid?: string;
		/**
		 * Columns can be resized by dragging their header's edge; the widths are remembered on
		 * this device under this name. Off on narrow tables, which never scroll sideways.
		 */
		resizeKey?: string;
		/** With `lazy`: plain text for a row header until the row comes near the screen. */
		rowLabel?: (row: T) => string;
		/**
		 * Draws this many rows, then the next as many each time the end comes near (Trevor,
		 * 2026-10-18: one shared paged table for everything search lists). Unset draws all.
		 */
		pageSize?: number;
		/**
		 * The table runs to the walls of a frame around it (Trevor, 2026-10-18, the Library:
		 * "doesn't need to be a separate instance with space between the walls"), so its rows
		 * keep their words off them. A table draws no box of its own (Trevor, 2026-12-23).
		 */
		framed?: boolean;
		/**
		 * What a narrow table's one header row says: `labels`, each column's name over it, or
		 * `sort`, only what the rows are sorted by. By default `sort` where names can't stand
		 * over their columns (`secondLine`, `stack`) or the row has one figure to name.
		 */
		narrowHeader?: 'labels' | 'sort';
		/**
		 * Rows still to come from elsewhere (a site's next pages): their space is kept below
		 * the drawn rows, and `onend` is called when it comes near.
		 */
		moreRows?: number;
		onend?: () => void;
		/** False: every column shown, with no column picker (the Character Lab's rows, plan M47). */
		controls?: boolean;
	}

	let {
		label,
		columns: allColumns,
		rows: allRows,
		key,
		cell,
		sort,
		onSort,
		filter,
		narrow = 'hide',
		fit = 'container',
		fill = false,
		lazy = false,
		rowEstimate = '3rem',
		twoLineRowEstimate = `calc(${rowEstimate} + 1.75rem)`,
		rowAttrs,
		rowSelected,
		none,
		waiting,
		waitingCell,
		testid,
		resizeKey,
		rowLabel,
		pageSize,
		framed = false,
		narrowHeader,
		moreRows = 0,
		onend,
		columnFilters = $bindable({}),
		oncount,
		onrows,
		hideKey,
		controls = true
	}: Props = $props();

	/** Enough to fill a laptop's window under the header. */
	const WAITING_ROWS = 12;

	/** The row header, else the first column: it names the row, so it can't be hidden. */
	const fixedColumn = $derived(allColumns.find((c) => c.rowHeader) ?? allColumns[0]);
	const hidden = $derived(new HiddenColumns(hideKey ?? resizeKey ?? ''));
	const keeps = (c: DataColumn<K, T>) => !controls || c === fixedColumn || !!c.alwaysShown;
	const columns = $derived(allColumns.filter((c) => keeps(c) || !hidden.has(c.id)));
	const canFilter = (column: DataColumn<K, T>) =>
		!!column.value || (!!column.filterable && !!filter);
	const picker = $derived(controls && allColumns.length > 1);
	const filterable = $derived(columns.filter(canFilter));
	const hasTools = $derived(picker || filterable.length > 0);

	function setHidden(id: string, hide: boolean) {
		hidden.set(id, hide);
		// A hidden column's filter would keep rows out with nothing on screen to say so.
		if (hide && id in columnFilters) setFilter(id as K, undefined);
	}

	function setFilter(id: K, value: ColumnFilter | undefined) {
		const next = { ...columnFilters };
		if (value && isActive(value)) next[id] = value;
		else delete next[id];
		columnFilters = next;
	}

	const valueColumns = $derived(new Map(allColumns.map((c) => [c.id as string, c])));
	const rows = $derived(
		applyFilters(allRows, columnFilters, (row, id): Value => valueColumns.get(id)?.value?.(row))
	);
	$effect.pre(() => {
		oncount?.(rows.length);
		onrows?.(rows);
	});

	const widths = $derived(resizeKey ? new TableWidths(resizeKey) : undefined);
	const resizable = (column: DataColumn<K, T>) => !!widths && !column.fixed;
	const track = (column: DataColumn<K, T>) => column.width ?? 'minmax(0, 1fr)';
	const dragged = (column: DataColumn<K, T>) =>
		resizable(column) ? widths?.current[column.id] : undefined;
	/**
	 * The header padding the handles take in column `i` (see `th.resizable` below), in --hit.
	 * A table that fits its box has them in the gaps between its columns.
	 */
	function room(i: number): string | undefined {
		if (fit !== 'content') return undefined;
		const end = resizable(columns[i]) ? (i === columns.length - 1 ? 1 : 0.5) : 0;
		const start = i > 0 && resizable(columns[i - 1]) ? 0.5 : 0;
		return end + start ? `${end + start} * var(--hit)` : undefined;
	}
	// Dragged widths apply to the full table only; narrow tables keep their own tracks.
	// A resizable column also gets room for its handle, so its header keeps its width.
	const tracks = $derived(columns.map((c, i) => columnTrack(dragged(c), track(c), room(i))));
	const sharesLast = $derived(!!columns.at(-1)?.underTools);
	/** The header's tools have a track of their own, empty in the rows unless `underTools`. */
	const withTools = (tracks: readonly string[]) =>
		(hasTools && !sharesLast ? [...tracks, 'var(--tap-target)'] : tracks).join(' ');
	const template = $derived(withTools(tracks));
	const flexible = (track: string) => /fr|%|minmax|auto|content/.test(track);
	/**
	 * Where each column that stays in view sideways starts: the columns up to and including
	 * the row header (Reference: icon and name), else just the first. Offsets need fixed widths.
	 */
	const stickyStarts = $derived.by(() => {
		const header = columns.findIndex((c) => c.rowHeader);
		const last = header > 0 && !tracks.slice(0, header).some(flexible) ? header : 0;
		return tracks
			.slice(0, last + 1)
			.map((_, i) => (i === 0 ? '0rem' : `calc(${tracks.slice(0, i).join(' + ')})`));
	});
	const mediumTemplate = $derived(withTools(tracks.filter((_, i) => !columns[i].wider)));
	const secondLine = $derived(columns.filter((c) => c.secondLine && !c.wide && !c.wider));
	const kept = $derived(columns.filter((c) => !c.wide && !c.wider));
	/** The first kept column with a name to show: a narrow header's tools share its place. */
	const named = $derived(
		Math.max(
			0,
			kept.findIndex((c) => !c.hideLabel)
		)
	);
	/** A narrow table's header row says what it is sorted by, not its columns' names. */
	const bar = $derived(
		(hasTools || columns.some((c) => c.sortable)) &&
			(narrow === 'stack' ||
				secondLine.length > 0 ||
				(narrowHeader ? narrowHeader === 'sort' : kept.length <= 2))
	);
	// Two lines: the second line's tracks, its first column taking what the others leave.
	const narrowTemplate = $derived(
		secondLine.length > 0
			? secondLine
					.map(track)
					.map((width, i) => (i > 0 || width.includes('fr') ? width : 'minmax(0, 1fr)'))
					.join(' ')
			: kept.map(track).join(' ')
	);

	const built = new SvelteSet<string>();
	let body = $state<HTMLElement>();

	// `fit="content"`: a wide table scrolls inside its own box, no taller than the screen, so
	// its sideways scrollbar is always in reach (Trevor, 2026-10-16). Narrow tables (stacked
	// rows on phones) are not boxed: they scroll with the page and never sideways.
	let scroller = $state<HTMLElement>();
	let narrowNow = $state(false);
	const boxed = $derived(fit === 'content' && !narrowNow);
	/** Rows are "near" relative to the box they scroll in: the table's own, or the page. */
	const root = $derived(boxed ? (scroller ?? null) : null);

	const paging = new RowPaging<T>({
		rows: () => rows,
		key: (row) => key(row),
		pageSize: () => pageSize,
		moreRows: () => moreRows,
		scroller: () => scroller,
		fill: () => fill,
		root: () => root,
		onend: () => onend?.()
	});

	/** Tracks the same 40rem limit as the container query below. */
	function watchWidth(element: HTMLElement) {
		const check = () => {
			const rem = rootFontPx();
			narrowNow = element.getBoundingClientRect().width <= 40 * rem;
		};
		// Now, so the first rows are measured against the right box.
		check();
		if (typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(check);
		observer.observe(element);
		return () => observer.disconnect();
	}

	/**
	 * Rows on or near the screen are built before the browser paints, whenever the rows
	 * change (first show, sort, filter): the observer in near.ts only reports after a paint,
	 * which showed each visible row's name a frame before the rest of it. The observer still
	 * builds rows as they come near while scrolling.
	 */
	$effect(() => {
		void rows;
		if (!lazy || !body) return;
		// Only what is on screen (and a little more) before the paint; near.ts builds further
		// ahead after it, so a sort or the first show costs no more than the visible rows.
		const scrolls = root && root.scrollHeight > root.clientHeight;
		const view = scrolls ? root.getBoundingClientRect() : { top: 0, bottom: innerHeight };
		const reach = (view.bottom - view.top) / 4;
		for (const tr of body.children as HTMLCollectionOf<HTMLElement>) {
			const key = tr.dataset.rowKey;
			if (key === undefined || built.has(key)) continue;
			const box = tr.getBoundingClientRect();
			if (box.top > view.bottom + reach) break;
			if (box.bottom > view.top - reach) built.add(key);
		}
	});

	const resize = new ColumnResize<K>({
		widths: () => widths,
		handleRoom: (id) => room(columns.findIndex((c) => c.id === id))
	});

	function ariaSort(column: DataColumn<K, T>) {
		if (!column.sortable) return undefined;
		return sort?.column === column.id ? sort.direction : 'none';
	}
</script>

<!--
	One table for the whole app (Scripts, Reference). Rows are grid rows with the same fixed
	tracks, so every row lines up without table layout, and `content-visibility` lets the
	browser skip rows off screen: sorting 181 Reference rows went from about 1.2 s to 0.2 s
	at 4x CPU throttling. Sorting sits in the header row itself, with one Filters button.
	Thin lines part the rows, with no box around them (Trevor, 2026-12-23: "Open lines").
-->
<div
	class="data-table {narrow}"
	class:two-line={narrow === 'hide' && secondLine.length > 0}
	class:fit-content={fit === 'content'}
	class:boxed
	class:framed
	class:bar
	class:fill
	class:lazy
	style:--columns={template}
	style:--columns-medium={mediumTemplate}
	style:--tools-column={named + 1}
	style:--columns-narrow={narrowTemplate}
	style:--row-estimate-line={rowEstimate}
	style:--row-estimate-two-line={twoLineRowEstimate}
	{@attach watchWidth}
>
	{#if waiting}<p class="visually-hidden" role="status">{waiting}</p>{/if}
	<div
		class="scroll"
		{@attach moreGlow}
		role={fit === 'content' ? 'region' : undefined}
		aria-label={fit === 'content' ? `${label} table` : undefined}
		bind:this={scroller}
	>
		<table aria-label={label} aria-busy={waiting ? true : undefined} data-testid={testid}>
			<thead>
				<tr>
					{#each columns as column, i (column.id)}
						<th
							scope="col"
							data-col={column.id}
							class:wide={column.wide}
							class:wider={column.wider}
							class:end={column.align === 'end'}
							class:resizable={resizable(column)}
							class:after-resizable={i > 0 && resizable(columns[i - 1])}
							class:lead={column === kept[0]}
							class:shares-tools={column === kept[named]}
							class:last={i === columns.length - 1}
							class:sticky={i < stickyStarts.length}
							class:sticky-end={i === stickyStarts.length - 1}
							style:--sticky-start={stickyStarts[i]}
							aria-sort={ariaSort(column)}
						>
							<div class="head">
								{#if column.sortable && !(bar && narrowNow)}
									<button type="button" class="sort" onclick={() => onSort?.(column.id)}>
										<span class="label">{column.label}</span>
										{#if sort?.column === column.id}
											<Icon
												name={sort.direction === 'ascending' ? 'sortAscending' : 'sortDescending'}
											/>
										{/if}
									</button>
								{:else}
									<span class="plain" class:visually-hidden={column.hideLabel}>{column.label}</span>
								{/if}
							</div>
							{#if resizable(column)}
								<!-- A focusable separator is a widget (ARIA 1.2 window splitter); Svelte lists it as static. -->
								<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
								<span
									class="resize"
									class:last={i === columns.length - 1}
									class:active={resize.resizing === column.id}
									role="separator"
									aria-orientation="vertical"
									aria-label="Resize {column.label}"
									aria-valuemin={minWidthOf(column)}
									aria-valuemax={MAX_WIDTH}
									aria-valuenow={widths?.current[column.id]}
									tabindex="0"
									data-resize={column.id}
									onpointerdown={(e) => resize.start(column, e)}
									onpointermove={(e) => resize.move(column, e)}
									onpointerup={(e) => resize.end(column, e)}
									onpointercancel={(e) => resize.end(column, e)}
									onkeydown={(e) => resize.key(column, e)}
								></span>
							{/if}
						</th>
					{/each}
					{#if hasTools || bar}
						<td class="tools" class:only-bar={!hasTools} class:over-last={sharesLast}>
							<TableTools
								columns={allColumns}
								shown={columns}
								{keeps}
								onshow={(id, show) => setHidden(id, !show)}
								{picker}
								{filterable}
								rows={allRows}
								filters={columnFilters}
								onfilter={setFilter}
								{filter}
								empty={t('common.none')}
								bar={bar && narrowNow}
								{sort}
								{onSort}
								lead={kept[named]?.label}
							/>
						</td>
					{/if}
				</tr>
			</thead>
			<tbody bind:this={body} {@attach rowTap}>
				{#each paging.drawn as row (key(row))}
					{@const id = key(row)}
					{@const ready = !lazy || built.has(id)}
					<!--
						A row far from the screen is only its row header: no empty cells, so switching
						to the table or re-sorting creates a few hundred elements, not a few thousand.
					-->
					<tr
						{...rowAttrs?.(row)}
						data-row-key={lazy ? id : undefined}
						class:selected={rowSelected?.(row)}
						class:pending={!ready}
						{@attach lazy && near(() => built.add(id), undefined, root)}
					>
						{#each columns as column, c (column.id)}
							{#if column.rowHeader}
								<th
									scope="row"
									data-col={column.id}
									class:lead={column === kept[0]}
									class:flush={column.flush}
									class:sticky={c < stickyStarts.length}
									class:sticky-end={c === stickyStarts.length - 1}
									style:--sticky-start={stickyStarts[c]}
									style:--col={ready ? undefined : c + 1}
									>{#if ready || !rowLabel}{@render cell(row, column)}{:else}{rowLabel(
											row
										)}{/if}</th
								>
							{:else if ready}
								<td
									data-col={column.id}
									data-label={column.label}
									class:wide={column.wide}
									class:wider={column.wider}
									class:end={column.align === 'end'}
									class:stack-head={column.stackHead}
									class:lead={column === kept[0]}
									class:flush={column.flush}
									class:tail={column === secondLine.at(-1)}
									class:sticky={c < stickyStarts.length}
									class:sticky-end={c === stickyStarts.length - 1}
									style:--sticky-start={stickyStarts[c]}
								>
									{@render cell(row, column)}
								</td>
							{/if}
						{/each}
					</tr>
				{:else}
					{#if waiting}
						{#each { length: WAITING_ROWS }, row (row)}
							<tr class="waiting" aria-hidden="true">
								{#each columns as column (column.id)}
									<td
										data-col={column.id}
										class:wide={column.wide}
										class:wider={column.wider}
										class:end={column.align === 'end'}
										class:lead={column === kept[0]}
										class:tail={column === secondLine.at(-1)}
									>
										{#if waitingCell}{@render waitingCell(column, row)}{:else}<Placeholder
												width="60%"
											/>{/if}
									</td>
								{/each}
							</tr>
						{/each}
					{:else}
						<tr class="empty"><NoneState as="td" colspan={columns.length} {...none} /></tr>
					{/if}
				{/each}
				{#if paging.undrawn > 0}
					<!-- Comes near the screen: more rows are drawn (a new watcher each time). -->
					{#key paging.drawn.length}
						<tr
							class="more-rows"
							aria-hidden="true"
							style:--undrawn={paging.undrawn}
							{@attach (space) => near(() => paging.reachEnd(space), '200% 0px', root)(space)}
						></tr>
					{/key}
				{/if}
			</tbody>
		</table>
	</div>
</div>

<style>
	.data-table {
		/* A resize handle's width: a full tap target for touch, narrower for a mouse. */
		--hit: var(--tap-target);
		/* Space parts the columns and one thin line the rows; the table has no box. */
		--gap: calc(1.5 * var(--u));
		/* Above and below each cell. A `flush` cell's own button or link reads it. */
		--row-pad: calc(0.625 * var(--u));
		/* From the table's edge to its words: none, so they line up with the page's, unless the
		   table runs to the edges of a page with no margin (`--table-edge`). */
		--edge: var(--table-edge, 0rem);
		container: data-table / inline-size;
		min-width: 0;
		/* Keeps the sticky header and pinned cells' z-index inside the table, so a sticky
		   heading around it (a Settings section's) stays on top while the table scrolls under. */
		isolation: isolate;
	}
	.scroll {
		max-width: 100%;
		overflow-x: auto;
		overscroll-behavior-x: contain;
	}
	.framed {
		--edge: var(--space-3);
	}
	/* Its handles take the room between columns, and a cell keeps its own padding, so nothing
	   shows between a pinned cell and the ones sliding under it. */
	.fit-content {
		--gap: 0rem;
	}
	.fill {
		height: 100%;
	}
	.fill .scroll {
		height: 100%;
		/* Both ways: resized columns can make the table wider than its box. */
		overflow: auto;
		overscroll-behavior: contain;
	}
	/* Above pinned cells (z-index 2), which rows stack even where they don't stick. */
	.fill thead {
		position: sticky;
		top: 0;
		z-index: var(--z-above-3);
	}
	table,
	thead,
	tbody {
		display: block;
	}
	table {
		width: 100%;
	}
	.fit-content table {
		width: max-content;
		min-width: 100%;
	}
	.boxed .scroll {
		/* The screen's height: the sideways scrollbar is always on screen. */
		max-height: calc(100dvh - var(--app-top) - var(--space-4));
		overflow: auto;
		/* Sideways stays in the box; at the top or bottom, the page carries on scrolling. */
		overscroll-behavior: contain auto;
	}
	.boxed thead {
		position: sticky;
		top: 0;
		z-index: var(--z-above-3);
	}
	/* The row's name (and anything before it) stays in view while the rest scrolls sideways. */
	.sticky {
		position: sticky;
		inset-inline-start: var(--sticky-start);
		z-index: var(--z-above);
	}
	/* Filled as whatever they sit on, so rows pass under them and no band shows at rest. */
	.fill thead,
	.boxed thead,
	.boxed .sticky {
		background: var(--pin-background, var(--surface));
		background-attachment: fixed;
	}
	/* A line where the scrolling columns slide under. */
	.boxed .sticky-end {
		box-shadow: inset -1px 0 var(--row-line);
	}
	/*
	 * Pinned header cells sit above the scrolling ones, resize lines included (Trevor,
	 * 2026-10-18: header lines showed over the pinned columns when scrolled sideways).
	 */
	thead .sticky {
		z-index: var(--z-above-3);
	}
	tbody .sticky {
		z-index: var(--z-above-2);
	}
	tr {
		display: grid;
		grid-template-columns: var(--columns);
		column-gap: var(--gap);
		padding-inline: var(--edge);
		border-bottom: 1px solid var(--row-line);
	}
	/*
	 * Lazy tables' rows off screen skip layout and paint; `auto` remembers each row's real
	 * height. Only there: Search's rows on a phone didn't follow a swipe until the finger
	 * lifted (Trevor, 2026-10-18), and light rows gain nothing from skipping.
	 */
	table {
		--row-estimate: var(--row-estimate-line);
	}
	.lazy tbody tr {
		content-visibility: auto;
		contain-intrinsic-block-size: auto var(--row-estimate);
	}
	th,
	td {
		min-width: 0;
		padding: var(--row-pad) 0;
		text-align: start;
		font-variant-numeric: tabular-nums;
	}
	tbody th,
	tbody td {
		align-content: center;
	}
	.fit-content :is(th, td) {
		padding-inline: var(--space-2);
	}
	.end {
		text-align: end;
	}
	tbody .flush {
		padding: 0;
	}
	tbody tr:has(> .flush > :global(:is(a, button):not(:disabled))) {
		cursor: pointer;
	}
	tr.selected {
		background: var(--surface-selected);
	}
	thead tr {
		border-bottom-color: var(--head-line);
	}
	thead th,
	thead td {
		position: relative;
		display: flex;
		align-items: center;
		padding: 0;
	}
	.tools {
		justify-content: flex-end;
	}
	.tools.over-last {
		grid-area: 1 / -2 / auto / -1;
	}
	.only-bar {
		display: none;
	}
	/* The drag handle straddles the header's end edge (inside it for the last column), or sits
	   in the gap after it. Its line shows under the pointer or in focus. */
	@media (pointer: fine) {
		.data-table {
			--hit: calc(0.75 * var(--u));
			--row-pad: calc(0.45 * var(--u));
		}
	}
	/*
	 * A table that fits its box (Scripts) has no room for touch-sized handles beside its
	 * columns, so on touch screens it keeps its own widths and shows no handles.
	 */
	@media (pointer: coarse) {
		.data-table:not(.fit-content) {
			--hit: 0rem;
		}
		.data-table:not(.fit-content) .resize {
			display: none;
		}
	}
	/* Each half of a handle has its own room, so it never covers a sort or filter button. */
	.fit-content thead th.resizable {
		padding-inline-end: calc(0.5 * var(--hit));
	}
	.fit-content thead th.resizable.last {
		padding-inline-end: var(--hit);
	}
	.fit-content thead th.after-resizable {
		padding-inline-start: calc(0.5 * var(--hit));
	}
	.resize {
		position: absolute;
		inset-block: 0;
		inset-inline-end: calc(-0.5 * (var(--hit) + var(--gap)));
		z-index: var(--z-above-2);
		display: flex;
		justify-content: center;
		width: var(--hit);
		cursor: col-resize;
		touch-action: none;
	}
	/* The last column's handle stays inside the table, so it never widens the scroll box. */
	.fit-content .resize.last {
		inset-inline-end: 0;
		justify-content: flex-end;
	}
	.resize::after {
		content: '';
		width: calc(0.125 * var(--u));
		margin-block: var(--space-2);
		border-radius: var(--radius-full);
		background: transparent;
	}
	.fit-content .resize::after {
		background: var(--border);
	}
	.resize:hover::after,
	.resize:focus-visible::after,
	.resize.active::after {
		width: calc(0.25 * var(--u));
		background: var(--accent);
	}
	/* A header keeps its label and sort arrow on one line (Trevor, 2026-10-18). */
	.head {
		display: flex;
		align-items: center;
		width: 100%;
		min-width: 0;
	}
	.end .head {
		justify-content: flex-end;
	}
	.sort,
	.plain {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		flex: 0 1 auto;
		min-width: 0;
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		color: var(--on-surface-muted);
		font: inherit;
		font-size: 0.875rem;
		font-weight: 500;
		text-align: start;
		max-width: 100%;
		--icon-size: calc(0.95 * var(--u));
	}
	.fit-content :is(.sort, .plain) {
		padding-inline: var(--space-2);
	}
	/*
	 * Labels stay on one line (Trevor, 2026-10-18: Starting alignment took two); columns are
	 * sized to fit them, and one dragged narrower cuts its label short.
	 */
	.label,
	.plain {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.label {
		min-width: 0;
	}
	.end .sort {
		justify-content: flex-end;
	}
	.sort {
		cursor: pointer;
	}
	.sort:hover,
	th[aria-sort='ascending'] .sort,
	th[aria-sort='descending'] .sort {
		color: var(--on-surface);
	}
	/* Only the sorted column has an arrow. */
	th[aria-sort='ascending'] .sort,
	th[aria-sort='descending'] .sort {
		font-weight: 700;
	}
	.sort :global(.icon) {
		flex: none;
		color: var(--heading);
	}
	tbody th {
		font-weight: 600;
	}
	/* A row not built yet keeps its header in its own column. */
	tr.pending th {
		grid-column: var(--col);
	}
	.more-rows {
		height: calc(var(--undrawn) * var(--row-estimate));
	}
	.empty {
		--none-inset: 0rem;
	}
	.empty > :global(td) {
		align-content: center;
		grid-column: 1 / -1;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	@container data-table (min-width: 60rem) {
		.data-table:not(.fit-content) tr {
			column-gap: calc(2 * var(--u));
		}
	}

	/* `hide` on a medium table: the `wider` columns go first. */
	@container data-table (max-width: 57rem) {
		.hide tr {
			grid-template-columns: var(--columns-medium);
		}
		.hide .wider {
			display: none;
		}
	}

	@container data-table (max-width: 40rem) {
		/* Narrow tables fit the screen as they are: nothing to resize. */
		.resize {
			display: none;
		}
		.boxed .scroll {
			max-height: none;
			overflow-y: visible;
		}
		.sticky,
		thead .sticky {
			position: static;
		}
		tr {
			column-gap: var(--u);
		}
		/* One line: what the rows are sorted by, then Filters. The columns' names stay for
		   screen readers. */
		.bar thead tr {
			display: block;
		}
		.bar thead th {
			position: absolute;
			width: 1px; /* px-ok: out of sight, for screen readers */
			height: 1px; /* px-ok: out of sight, for screen readers */
			overflow: hidden;
			clip-path: inset(50%);
		}
		.bar .tools {
			display: block;
		}
		/* Under its own names, the tools share the first name's column, so no row gives up room. */
		.hide:not(.bar) thead tr {
			grid-auto-flow: dense;
		}
		.hide:not(.bar) thead .shares-tools,
		.hide:not(.bar) .tools {
			/* Over the pinned name it shares the place of. */
			z-index: var(--z-above-2);
			grid-area: 1 / var(--tools-column);
		}
		.hide:not(.bar) .tools {
			justify-self: end;
		}
		/* `hide`: the wide columns go. */
		.hide tr {
			grid-template-columns: var(--columns-narrow);
		}
		.hide .wide,
		.hide .wider {
			display: none;
		}
		/* `secondLine`: the first column has the first line to itself; the rest wrap under it. */
		.two-line table {
			--row-estimate: var(--row-estimate-two-line);
		}
		.two-line .lead {
			grid-column: 1 / -1;
		}
		/* The second line sits close under the first: one row, not two. */
		.two-line tbody td:not(.lead) {
			padding-top: 0;
		}
		/* It ends where the row does. */
		.two-line .tail,
		.two-line .tail > :global(*) {
			justify-content: flex-end;
			text-align: end;
		}
		.two-line tbody td.flush:not(.lead) > :global(*) {
			min-height: 0;
			padding-top: 0;
		}

		/* `stack`: the same fields as the table, each with its label, one block per row. */
		/* clip, not visible: tap areas past a word must not widen the box (no sideways scroll). */
		.stack .scroll {
			overflow-x: clip;
		}
		.stack table {
			width: auto;
			min-width: 0;
		}
		.stack tbody tr {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			padding-block: var(--space-3);
		}
		.stack tbody :is(th, td) {
			padding: var(--space-1) 0;
		}
		/* As on the cards: the value sits beside its label when there is room, else under it. */
		.stack tbody td:not(.stack-head) {
			grid-column: 1 / -1;
			display: flex;
			flex-wrap: wrap;
			align-items: baseline;
			gap: var(--space-1) var(--space-2);
		}
		.stack tbody td:not(.stack-head)::before {
			content: attr(data-label);
			color: var(--on-surface-muted);
			font-size: 0.75rem;
		}
		.stack tr.pending th {
			grid-column: auto;
		}
		.stack .empty > :global(td)::before {
			content: none;
		}
	}
</style>
