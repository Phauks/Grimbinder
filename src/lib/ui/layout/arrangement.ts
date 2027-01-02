/**
 * Where a game's panels sit round its board on a wide screen (plan M225; Trevor, 2026-12-31:
 * "Panels you can move should be first item"). A panel is the sidebar, or one of its views taken
 * out to be always in sight (chat, notes). Each side of the board has columns of one or two
 * places, and a place holds a panel, or several as tabs of one page (Trevor, 2026-12-31: "allow
 * multiple tabs on opened panels"). The board takes what is left, so a panel never covers it. A phone, or a tablet held
 * upright, has no room for this and keeps the one sidebar.
 */
export const SIDEBAR = 'sidebar';
/** The call's faces: not a view of the sidebar, they are by the board until they are moved. */
export const VIDEOS = 'videos';

/** A panel: the sidebar, the videos, or the view it is. */
export type PanelId<V extends string> = V | typeof SIDEBAR | typeof VIDEOS;
export type Side = 'left' | 'right';
/** The panels in one place, as tabs in this order; the sidebar has tabs of its own, so is alone. */
export type Place<V extends string> = readonly PanelId<V>[];
/** From top to bottom. */
export type Column<V extends string> = readonly Place<V>[];
/** Each side's columns, in the order they are on the screen, from left to right. */
export type Arrangement<V extends string> = Readonly<Record<Side, readonly Column<V>[]>>;

/**
 * Somewhere a panel can go: a column of its own by the board, half of another's, a tab with
 * another, or back in.
 */
export type Spot<V extends string> =
	| { kind: 'side'; side: Side }
	| { kind: 'over' | 'under' | 'with'; panel: PanelId<V> }
	| { kind: 'inside' };

const SIDES: readonly Side[] = ['left', 'right'];
const MOST_IN_COLUMN = 2;
/** More tabs than this don't fit the narrowest column, beside the page's X. */
const MOST_TABS = 4;

/** The widths the columns share out, in rem. */
const PANEL_WIDTH = 20;
/** Between two columns (`--space-4`). */
const GAP = 1;
/** The board keeps at least this: its top bar and a full table's names still fit. */
const BOARD_LEAST = 33;

/** The sidebar's width: room for its rail and a readable view, never more than the board can give. */
export function sidebarWidth(room: number): number {
	return Math.max(0.3 * room, Math.min(26, 0.45 * room));
}

/** The narrowest a column can be made (the sidebar's rail and a readable view need the most). */
const LEAST_WIDTH = 18;
const LEAST_SIDEBAR = 22;
/** The least of a shared column's height either panel can be left with. */
const LEAST_SHARE = 0.25;

/** What a person made of the columns: the sizes they chose, by panel, where they chose any. */
export interface PanelSizes {
	/** In rem; every panel in a column that was resized has its width. */
	readonly widths: Readonly<Partial<Record<string, number>>>;
	/** The share of a column's height the panel on top has, by that panel. */
	readonly shares: Readonly<Partial<Record<string, number>>>;
}

export const USUAL_SIZES: PanelSizes = { widths: {}, shares: {} };

/**
 * Whether panels can be moved on a screen `room` rem wide: only where the board beside the
 * sidebar has the room it needs, which its top bar needs too for the button that moves them.
 */
export function roomToMove(room: number): boolean {
	return room - sidebarWidth(room) - GAP >= BOARD_LEAST;
}

/** The screen as it is until someone moves a panel. */
export function usualArrangement<V extends string>(): Arrangement<V> {
	return { left: [], right: [[[SIDEBAR]]] };
}

export function isUsual(arrangement: Arrangement<string>): boolean {
	return !arrangement.left.length && panelsIn(arrangement).length === 1;
}

/** Every panel out on the screen, the sidebar's too. */
export function panelsIn<V extends string>(arrangement: Arrangement<V>): PanelId<V>[] {
	return SIDES.flatMap((side) => arrangement[side].flat(2));
}

const inColumn = (column: Column<string>, panel: string) => column.flat().includes(panel);

/** The place `panel` has, with whatever shares it; none while it isn't out. */
export function placeOf<V extends string>(
	arrangement: Arrangement<V>,
	panel: PanelId<V>
): Place<V> | undefined {
	return SIDES.flatMap((side) => arrangement[side].flat()).find((place) => place.includes(panel));
}

function without<V extends string>(
	arrangement: Arrangement<V>,
	gone: readonly PanelId<V>[]
): Arrangement<V> {
	const kept = (side: Side) =>
		arrangement[side]
			.map((column) =>
				column
					.map((place) => place.filter((panel) => !gone.includes(panel)))
					.filter((place) => place.length)
			)
			.filter((column) => column.length);
	return { left: kept('left'), right: kept('right') };
}

/** `panel` moved to `spot`; the arrangement as it was where it can't go there. */
export function movePanel<V extends string>(
	arrangement: Arrangement<V>,
	panel: PanelId<V>,
	spot: Spot<V>
): Arrangement<V> {
	if (spot.kind === 'inside')
		return panel === SIDEBAR ? arrangement : without(arrangement, [panel]);
	const rest = without(arrangement, [panel]);
	// A new column goes by the board, inside any there already.
	if (spot.kind === 'side')
		return spot.side === 'left'
			? { ...rest, left: [...rest.left, [[panel]]] }
			: { ...rest, right: [[[panel]], ...rest.right] };
	const { kind, panel: beside } = spot;
	// The sidebar's own tabs are its views.
	if (kind === 'with' && [panel, beside].includes(SIDEBAR)) return arrangement;
	let placed = false;
	const joined = (side: Side) =>
		rest[side].map((column) => {
			if (!inColumn(column, beside)) return column;
			if (kind === 'with') {
				return column.map((place) => {
					if (!place.includes(beside) || place.length >= MOST_TABS) return place;
					placed = true;
					return [...place, panel];
				});
			}
			if (column.length >= MOST_IN_COLUMN) return column;
			placed = true;
			return kind === 'over' ? [[panel], ...column] : [...column, [panel]];
		});
	const next = { left: joined('left'), right: joined('right') };
	return placed ? next : arrangement;
}

/** Only the panels a screen has now: the sidebar, and `views` (the videos while there are any). */
export function keepPanels<V extends string>(
	arrangement: Arrangement<V>,
	views: readonly PanelId<V>[]
): Arrangement<V> {
	const gone = panelsIn(arrangement).filter((panel) => panel !== SIDEBAR && !views.includes(panel));
	return gone.length ? without(arrangement, gone) : arrangement;
}

/** The width a column has until it is resized, in rem. */
export function columnWidth(column: Column<string>, room: number): number {
	return inColumn(column, SIDEBAR) ? sidebarWidth(room) : PANEL_WIDTH;
}

/** The width someone gave a column, which goes by the sidebar where it is in it. */
function chosenWidth(column: Column<string>, sizes: PanelSizes): number | undefined {
	if (inColumn(column, SIDEBAR)) return sizes.widths[SIDEBAR];
	return column
		.flat()
		.map((panel) => sizes.widths[panel])
		.find((width) => width !== undefined);
}

/** What a column can do with at least: a wide one gives way before any panel has to go. */
function leastWidth(column: Column<string>, room: number, sizes: PanelSizes): number {
	const usual = columnWidth(column, room);
	return Math.min(chosenWidth(column, sizes) ?? usual, usual);
}

const columnsOf = <V extends string>({ left, right }: Arrangement<V>) => [...left, ...right];

/** What the board has over the least it needs, once the columns have `widths`. */
function spareRoom(widths: readonly number[], room: number): number {
	return room - BOARD_LEAST - widths.reduce((sum, width) => sum + width + GAP, 0);
}

/**
 * Each column's width in rem, from left to right, on a screen `room` rem wide; undefined where
 * it is the usual one. Columns made wider than usual share what a narrower window has to spare.
 */
export function columnWidths(
	arrangement: Arrangement<string>,
	room: number,
	sizes: PanelSizes
): (number | undefined)[] {
	const columns = columnsOf(arrangement);
	const least = columns.map((column) => leastWidth(column, room, sizes));
	const extra = columns.map((column, i) => (chosenWidth(column, sizes) ?? least[i]) - least[i]);
	const wanted = extra.reduce((sum, more) => sum + more, 0);
	const given = wanted && Math.min(1, Math.max(0, spareRoom(least, room)) / wanted);
	return columns.map((column, i) =>
		chosenWidth(column, sizes) === undefined ? undefined : least[i] + given * extra[i]
	);
}

/** A column's width now, and how far it can be taken with the others as they are. */
export function widthLimits(
	arrangement: Arrangement<string>,
	at: number,
	room: number,
	sizes: PanelSizes
): { now: number; least: number; most: number } {
	const columns = columnsOf(arrangement);
	const widths = columnWidths(arrangement, room, sizes).map(
		(width, i) => width ?? columnWidth(columns[i], room)
	);
	const now = widths[at];
	const usual = columnWidth(columns[at], room);
	const least = Math.min(inColumn(columns[at], SIDEBAR) ? LEAST_SIDEBAR : LEAST_WIDTH, usual);
	return { now, least, most: Math.max(now, now + spareRoom(widths, room)) };
}

/** The sizes with a column's width changed; without one, it is the usual width again. */
export function resizeColumn(
	sizes: PanelSizes,
	column: Column<string>,
	width: number | undefined
): PanelSizes {
	const widths = { ...sizes.widths };
	for (const panel of column.flat()) {
		if (width === undefined) delete widths[panel];
		else widths[panel] = width;
	}
	return { ...sizes, widths };
}

/** A panel's own name for the width of a column that shows a page to read. */
export const PAGE = 'page';
/** As wide as a letter's page reads well at, in rem; a narrower window gives what it has. */
const PAGE_WIDTH = 46;

/** The sizes while a column shows a page to read, which has a width of its own. */
export function pageSizes(sizes: PanelSizes, column: Column<string>): PanelSizes {
	return resizeColumn(sizes, column, sizes.widths[PAGE] ?? PAGE_WIDTH);
}

/** The share of a shared column's height its top panel has. */
export function topShare(column: Column<string>, sizes: PanelSizes): number {
	return column[0].map((panel) => sizes.shares[panel]).find((share) => share !== undefined) ?? 0.5;
}

/** The sizes with a shared column split elsewhere; without a share, in the middle again. */
export function splitColumn(
	sizes: PanelSizes,
	column: Column<string>,
	share: number | undefined
): PanelSizes {
	const shares = { ...sizes.shares };
	for (const panel of column[0]) {
		if (share === undefined) delete shares[panel];
		else shares[panel] = Math.min(1 - LEAST_SHARE, Math.max(LEAST_SHARE, share));
	}
	return { ...sizes, shares };
}

/**
 * What of the arrangement a screen `room` rem wide shows: columns go, the ones nearest the board
 * first, until the board has the room it needs, and their views are back in the sidebar until
 * the window is wider. The sidebar's own column always stays.
 */
export function fitArrangement<V extends string>(
	arrangement: Arrangement<V>,
	room: number,
	sizes: PanelSizes = USUAL_SIZES
): Arrangement<V> {
	let shown = arrangement;
	for (;;) {
		const least = columnsOf(shown).map((column) => leastWidth(column, room, sizes));
		if (spareRoom(least, room) >= 0) return shown;
		const spare = [...shown.right, ...shown.left.toReversed()].find(
			(column) => !inColumn(column, SIDEBAR)
		);
		if (!spare) return shown;
		shown = without(shown, spare.flat());
	}
}

/** Where `panel` can go on a screen `room` rem wide, other than where it is. */
export function spotsFor<V extends string>(
	arrangement: Arrangement<V>,
	panel: PanelId<V>,
	room: number,
	sizes: PanelSizes = USUAL_SIZES
): Spot<V>[] {
	const now = JSON.stringify(arrangement);
	const place = placeOf(arrangement, panel);
	// One name for each place, which is where the panel goes over, under or in with.
	const others = SIDES.flatMap((side) => arrangement[side].flat()).flatMap((place) =>
		place.filter((other) => other !== panel).slice(0, 1)
	);
	const all: Spot<V>[] = [
		...SIDES.map((side) => ({ kind: 'side' as const, side })),
		...others.flatMap((other) => [
			{ kind: 'over' as const, panel: other },
			{ kind: 'under' as const, panel: other },
			...(place?.includes(other) ? [] : [{ kind: 'with' as const, panel: other }])
		]),
		{ kind: 'inside' }
	];
	return all.filter((spot) => {
		const next = movePanel(arrangement, panel, spot);
		if (JSON.stringify(next) === now) return false;
		return panelsIn(fitArrangement(next, room, sizes)).length === panelsIn(next).length;
	});
}

/**
 * A remembered arrangement, or the usual one where it isn't one: every panel once, the sidebar
 * among them, and only views this screen has.
 */
export function readArrangement<V extends string>(
	raw: unknown,
	views: readonly V[]
): Arrangement<V> {
	const usual = usualArrangement<V>();
	if (typeof raw !== 'object' || raw === null) return usual;
	const { left, right } = raw as Record<Side, unknown>;
	const known = (panel: unknown): panel is PanelId<V> =>
		panel === SIDEBAR || panel === VIDEOS || views.includes(panel as V);
	const list = <T>(value: unknown, is: (item: unknown) => item is T): value is T[] =>
		Array.isArray(value) && value.every(is);
	const place = (value: unknown): value is PanelId<V>[] =>
		list(value, known) && value.length > 0 && (value.length === 1 || !value.includes(SIDEBAR));
	const column = (value: unknown): value is PanelId<V>[][] =>
		list(value, place) && value.length > 0 && value.length <= MOST_IN_COLUMN;
	const columns = (value: unknown): value is PanelId<V>[][][] => list(value, column);
	if (!columns(left) || !columns(right)) return usual;
	const panels = panelsIn({ left, right });
	if (!panels.includes(SIDEBAR) || new Set(panels).size !== panels.length) return usual;
	return { left, right };
}

/** Remembered sizes: only of this screen's panels, and only numbers a column can use. */
export function readSizes<V extends string>(raw: unknown, views: readonly V[]): PanelSizes {
	const { widths, shares } = (raw ?? {}) as Record<string, unknown>;
	const numbers = (value: unknown, least: number, most: number) =>
		Object.fromEntries(
			Object.entries(value ?? {}).filter(
				([panel, size]) =>
					([SIDEBAR, VIDEOS, PAGE].includes(panel) || views.includes(panel as V)) &&
					typeof size === 'number' &&
					size >= least &&
					size <= most
			)
		) as Record<string, number>;
	return {
		widths: numbers(widths, 1, Infinity),
		shares: numbers(shares, LEAST_SHARE, 1 - LEAST_SHARE)
	};
}
