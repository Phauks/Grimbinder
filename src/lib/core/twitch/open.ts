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
