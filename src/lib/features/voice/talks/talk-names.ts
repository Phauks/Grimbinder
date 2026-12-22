import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';

/** Someone in the call by the name the others know them by. */
export function talkName(call: Pick<VoiceCall, 'names'>, id: string): string {
	if (id === STORYTELLER) return t('voice.call.storyteller');
	return call.names[id] || t('voice.chat.someone');
}

/** Several of them in a sentence: "Eve and Fay". */
export function talkNames(call: Pick<VoiceCall, 'names'>, ids: readonly string[]): string {
	return intl.list(ids.map((id) => talkName(call, id)));
}
