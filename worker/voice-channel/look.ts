/**
 * Has the voice channel someone is in look at once at who may be there, and who may meet: after
 * a block, a suspension, or a change to the group. Each also looks by itself every minute.
 */
import type { MessagesRoutesEnv } from '../messages/lines.ts';
import { lineOf } from '../messages/lines.ts';

export type ChannelsEnv = Pick<MessagesRoutesEnv, 'ACCOUNT_LINES' | 'VOICE_CHANNELS'>;

export const channelAt = (env: Pick<ChannelsEnv, 'VOICE_CHANNELS'>, at: string) =>
	env.VOICE_CHANNELS.get(env.VOICE_CHANNELS.idFromString(at));
export const channelNamed = (env: Pick<ChannelsEnv, 'VOICE_CHANNELS'>, channel: string) =>
	env.VOICE_CHANNELS.get(env.VOICE_CHANNELS.idFromName(channel));

/** What was done stands whatever comes of this. */
async function quietly(look: () => Promise<unknown>): Promise<void> {
	try {
		await look();
	} catch (error) {
		console.error('Voice channel: not looked at again', String(error));
	}
}

/**
 * `account` blocked someone, was suspended or left a group. The shared data Worker runs some of
 * the same code without the channels (`env`), so the app's route calls this for it.
 */
export const lookAgainFor = (env: Partial<ChannelsEnv>, account: string): Promise<void> =>
	quietly(async () => {
		const { ACCOUNT_LINES, VOICE_CHANNELS } = env;
		if (!ACCOUNT_LINES || !VOICE_CHANNELS) return;
		const at = await lineOf({ ACCOUNT_LINES }, account).voiceNow();
		if (at) await channelAt({ VOICE_CHANNELS }, at).look();
	});

/** These channels were deleted, or their group or its chat ended. */
export const lookAgainAt = (
	env: Pick<ChannelsEnv, 'VOICE_CHANNELS'>,
	channels: readonly string[]
): Promise<void> =>
	quietly(() => Promise.all(channels.map((channel) => channelNamed(env, channel).look())));
