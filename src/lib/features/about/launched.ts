/**
 * Set for the tab (sessionStorage) once it has opened the app, so a reload is not a launch
 * (launch-update.svelte.ts). On its own so e2e tests can say the app is already open.
 */
export const LAUNCHED_KEY = 'grim-games:launched';
