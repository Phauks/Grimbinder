/**
 * Whether everyone may connect Twitch (plan M227; Trevor, 2026-12-31: "Everything, with the viewer
 * panel"). Until it has been tried on a real channel it is on Extensions for admins alone; then this
 * becomes true, with the privacy policy's lines on it.
 */
export const TWITCH_OPEN: boolean = false;

/**
 * The app as Twitch knows it, from its developer console. Public by design: signing in there needs
 * no secret (https://dev.twitch.tv/docs/authentication/register-app/). Empty until it is registered.
 */
export const TWITCH_CLIENT_ID: string = '';

/**
 * The viewer panel (programs/twitch-panel), as Twitch's console names it. Public too: it is part of
 * the panel's own address. Empty until it is made there, and then nothing here says there is one.
 */
export const TWITCH_PANEL_ID: string = '';
