/**
 * Where a game's panels sit round its board on a wide screen (plan M225; Trevor, 2026-12-31:
 * "Panels you can move should be first item"). A panel is the sidebar, or one of its views taken
 * out to be always in sight (chat, notes). Each side of the board has columns of one or two
 * panels; the board takes what is left, so a panel never covers it. A phone, or a tablet held
 * upright, has no room for this and keeps the one sidebar.
 */
export const SIDEBAR = 'sidebar';

/** A panel: the sidebar, or the view it is. */
export type PanelId<V extends string> = V | typeof SIDEBAR;
export type Side = 'left' | 'right';
/** From top to bottom. */
export type Column<V extends string> = readonly PanelId<V>[];
/** Each side's columns, in the order they are on the screen, from left to right. */
export type Arrangement<V extends string> = Readonly<Record<Side, readonly Column<V>[]>>;

/** Somewhere a panel can go: a column of its own by the board, half of another's, or back in. */
export type Spot<V extends string> =
	{ kind: 'side'; side: Side } | { kind: 'over' | 'under'; panel: PanelId<V> } | { kind: 'inside' };

const SIDES: readonly Side[] = ['left', 'right'];
const MOST_IN_COLUMN = 2;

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

/**
 * Whether panels can be moved on a screen `room` rem wide: only where the board beside the
 * sidebar has the room it needs, which its top bar needs too for the button that moves them.
 */
export function roomToMove(room: number): boolean {
	return room - sidebarWidth(room) - GAP >= BOARD_LEAST;
}

/** The screen as it is until someone moves a panel. */
export function usualArrangement<V extends string>(): Arrangement<V> {
	return { left: [], right: [[SIDEBAR]] };
}

export function isUsual(arrangement: Arrangement<string>): boolean {
	return !arrangement.left.length && panelsIn(arrangement).length === 1;
}

/** Every panel out on the screen, the sidebar's too. */
export function panelsIn<V extends string>(arrangement: Arrangement<V>): PanelId<V>[] {
	return SIDES.flatMap((side) => arrangement[side].flat());
}

function without<V extends string>(
	arrangement: Arrangement<V>,
	gone: readonly PanelId<V>[]
): Arrangement<V> {
	const kept = (side: Side) =>
		arrangement[side]
			.map((column) => column.filter((panel) => !gone.includes(panel)))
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
			? { ...rest, left: [...rest.left, [panel]] }
			: { ...rest, right: [[panel], ...rest.right] };
	const { kind, panel: beside } = spot;
	let placed = false;
	const joined = (side: Side) =>
		rest[side].map((column) => {
			if (!column.includes(beside) || column.length >= MOST_IN_COLUMN) return column;
			placed = true;
			return kind === 'over' ? [panel, ...column] : [...column, panel];
		});
	const next = { left: joined('left'), right: joined('right') };
	return placed ? next : arrangement;
}

/** Only the panels a screen has now: the sidebar, and `views`. */
export function keepPanels<V extends string>(
	arrangement: Arrangement<V>,
	views: readonly V[]
): Arrangement<V> {
	const gone = panelsIn(arrangement).filter((panel) => panel !== SIDEBAR && !views.includes(panel));
	return gone.length ? without(arrangement, gone) : arrangement;
}

/** The width a column asks for, in rem. */
export function columnWidth(column: Column<string>, room: number): number {
	return column.includes(SIDEBAR) ? sidebarWidth(room) : PANEL_WIDTH;
}

/**
 * What of the arrangement a screen `room` rem wide shows: columns go, the ones nearest the board
 * first, until the board has the room it needs, and their views are back in the sidebar until
 * the window is wider. The sidebar's own column always stays.
 */
export function fitArrangement<V extends string>(
	arrangement: Arrangement<V>,
	room: number
): Arrangement<V> {
	let shown = arrangement;
	for (;;) {
		const columns = [...shown.left, ...shown.right];
		const taken = columns.reduce((sum, column) => sum + columnWidth(column, room) + GAP, 0);
		if (room - taken >= BOARD_LEAST) return shown;
		const spare = [...shown.right, ...shown.left.toReversed()].find(
			(column) => !column.includes(SIDEBAR)
		);
		if (!spare) return shown;
		shown = without(shown, spare);
	}
}

/** Where `panel` can go on a screen `room` rem wide, other than where it is. */
export function spotsFor<V extends string>(
	arrangement: Arrangement<V>,
	panel: PanelId<V>,
	room: number
): Spot<V>[] {
	const now = JSON.stringify(arrangement);
	const others = panelsIn(arrangement).filter((other) => other !== panel);
	const all: Spot<V>[] = [
		...SIDES.map((side) => ({ kind: 'side' as const, side })),
		...others.flatMap((other) => [
			{ kind: 'over' as const, panel: other },
			{ kind: 'under' as const, panel: other }
		]),
		{ kind: 'inside' }
	];
	return all.filter((spot) => {
		const next = movePanel(arrangement, panel, spot);
		if (JSON.stringify(next) === now) return false;
		return panelsIn(fitArrangement(next, room)).length === panelsIn(next).length;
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
		panel === SIDEBAR || views.includes(panel as V);
	const columns = (value: unknown): value is PanelId<V>[][] =>
		Array.isArray(value) &&
		value.every(
			(column) =>
				Array.isArray(column) &&
				column.length > 0 &&
				column.length <= MOST_IN_COLUMN &&
				column.every(known)
		);
	if (!columns(left) || !columns(right)) return usual;
	const panels = panelsIn({ left, right });
	if (!panels.includes(SIDEBAR) || new Set(panels).size !== panels.length) return usual;
	return { left, right };
}
