/** Telling an account's open apps something (line.ts). */
import type { AccountEnv } from '../account/objects.ts';
import type { FriendsEnv } from '../friends/routes.ts';
import type { PushEnv } from '../push.ts';
import type { VoiceChannel } from '../voice-channel/voice-channel.ts';
import type { AccountLine } from './line.ts';
import type { Tell } from './places.ts';

export interface MessagesRoutesEnv extends AccountEnv, PushEnv, Pick<FriendsEnv, 'ROOMS'> {
	ACCOUNT_LINES: DurableObjectNamespace<AccountLine>;
	VOICE_CHANNELS: DurableObjectNamespace<VoiceChannel>;
}

export function lineOf(
	env: Pick<MessagesRoutesEnv, 'ACCOUNT_LINES'>,
	account: string
): DurableObjectStub<AccountLine> {
	return env.ACCOUNT_LINES.get(env.ACCOUNT_LINES.idFromName(account));
}

/** Tells the open apps of these accounts; returns the accounts that had one. */
export async function tellAll(env: MessagesRoutesEnv, { to, event }: Tell): Promise<string[]> {
	const accounts = [...new Set(to)];
	const heard = await Promise.allSettled(
		accounts.map((account) => lineOf(env, account).tell(event))
	);
	return accounts.filter((_, i) => {
		const each = heard[i];
		return each.status === 'fulfilled' && each.value;
	});
}
