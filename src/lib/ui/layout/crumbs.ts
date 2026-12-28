/** A page above this one, on its bar's path (PageBar): a link, or the name of what it is about. */
export interface Crumb {
	label: string;
	/** Resolved by the caller; none for something that is no page (the item being translated). */
	href?: string;
	/** The page's own way back, on a screen the menu doesn't list (`data-way-back`). */
	wayBack?: boolean;
}
