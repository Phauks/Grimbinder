/**
 * The key a streamer's device needs to send its game to its own channel's viewer panel (plan M227,
 * worker/twitch-panel.ts): asked with the streamer's Twitch key, and good for that channel alone.
 */
export const PANEL_KEY_API = '/api/twitch/panel-key';

export interface PanelKey {
	key: string;
	/** When it runs out. */
	until: number;
}
