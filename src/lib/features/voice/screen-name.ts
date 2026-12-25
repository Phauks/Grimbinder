import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

/** Who shares the screen this device sees, as its players know them. */
export function sharerOf(call: VoiceCall): string {
	const { who } = call.screen;
	return who === STORYTELLER ? t('voice.call.storyteller') : (call.names[who ?? ''] ?? '');
}

/** What the shared screen is called on this device: yours, or whose it is. */
export function screenTitle(call: VoiceCall): string {
	return call.screen.own ? t('voice.screen.yours') : t('voice.screen.of', { name: sharerOf(call) });
}
