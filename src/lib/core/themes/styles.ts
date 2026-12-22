/**
 * The named shapes a theme can give the app's buttons, tabs and headings (Trevor, 2026-12-22,
 * picked "A: Buttons, tabs and headings", mixed freely). A theme file holds only the names; how
 * each one is drawn belongs to the control itself (Button, Tabs, RailTabs, Collapsible). Files
 * keep these names, so none is renamed or dropped. The first of each is the default.
 */
export const THEME_STYLES = {
	/** Keys that stand up; flat plates with cut corners; flat and round. */
	buttons: ['raised', 'plate', 'pill'],
	/** A line or soft fill; a folder's tab joined to its page; filled in the main colour. */
	tabs: ['soft', 'folder', 'filled'],
	/** The words alone; a line after them; a band behind them. */
	headings: ['plain', 'ruled', 'band']
} as const;

export type StylePart = keyof typeof THEME_STYLES;
export type ThemeStyles = { [P in StylePart]: (typeof THEME_STYLES)[P][number] };

export const STYLE_PARTS = Object.keys(THEME_STYLES) as StylePart[];

export const DEFAULT_STYLES: ThemeStyles = { buttons: 'raised', tabs: 'soft', headings: 'plain' };

/** The styles this build has among `raw`'s; a name it doesn't know is left out. */
export function knownStyles(raw: unknown): Partial<ThemeStyles> {
	const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	return Object.fromEntries(
		STYLE_PARTS.flatMap((part) =>
			(THEME_STYLES[part] as readonly unknown[]).includes(input[part]) ? [[part, input[part]]] : []
		)
	);
}
