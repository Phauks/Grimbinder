/**
 * The screens a framed copy of the app can be (features/shell/DeviceFrame.svelte). Each size is
 * a device's CSS viewport (its screen's pixels divided by its pixel ratio), as browser device
 * lists such as Chrome DevTools' give it. A frame matches that size only: not the pixel
 * density, the notch or the browser's own bars.
 */
export interface Device {
	id: string;
	name: string;
	width: number;
	height: number;
}

/** The Storyteller's own screen: a tablet either way round, or a computer window. */
export const STORYTELLER_SCREENS: readonly Device[] = [
	{ id: 'ipad-landscape', name: 'iPad (landscape)', width: 1180, height: 820 },
	{ id: 'ipad-portrait', name: 'iPad (portrait)', width: 820, height: 1180 },
	{ id: 'laptop', name: 'Laptop', width: 1280, height: 800 },
	{ id: 'pixel-8', name: 'Pixel 8', width: 412, height: 915 }
];
