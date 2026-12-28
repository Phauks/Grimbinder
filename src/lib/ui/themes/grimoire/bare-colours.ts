/**
 * The first theme's colours as they are, for a page drawn without the app: the service
 * worker's offline page. No imports, since importing the theme would bring the app's own code
 * into the worker.
 */
export const BARE_COLOURS = {
	/** --surface */
	surface: '#140b0b',
	/** --surface-raised */
	raised: '#2a1813',
	/** --on-surface */
	text: '#efe2c4',
	/** --accent */
	accent: '#e7c873'
} as const;
