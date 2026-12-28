/**
 * What every page keeps of the voice channel this device is in: next to nothing, as few people
 * are in one. The call (channel-call.svelte.ts) and the list of who is in each
 * (who-is-in.svelte.ts) load with a group's page and put themselves here.
 */
import type { channelCall, ChannelPlace } from './channel-call.svelte.ts';

class ChannelNow {
	/** The app's one call in a voice channel, once a group's page was opened. */
	call = $state.raw<typeof channelCall>();
	/** Play a game was pressed in this channel: its people are asked once this device's Room is open. */
	startingFrom = $state.raw<ChannelPlace>();
	/** Someone came to a channel of the group's `chat` or left one; with none, that may be missed. */
	changed: (chat?: string) => void = () => {};
}

export const channelNow = new ChannelNow();
