import { t } from '#lib/i18n/locale.svelte.ts';
import { blur } from './blur/blur-state.svelte.ts';
import { centre } from './centre/centre-state.svelte.ts';
import type { VoiceCall } from './voice-call.svelte.ts';

/** Said until this device is in the call, so one that takes a moment never looks stuck. */
export function callWaiting(call: VoiceCall): string | undefined {
	if (!call.on || call.moderation.removed) return undefined;
	if (call.status === 'connecting' || call.status === 'joining') return t('voice.call.joining');
	return call.keeper.reconnecting ? t('voice.health.reconnecting') : undefined;
}

/** Something stops this device from being heard or seen: the Call view and its set-up warn. */
export function callTrouble(call: VoiceCall | undefined): boolean {
	return (
		!!call?.on &&
		(!!(call.problem ?? call.keeper.problem) || call.keeper.silent > 0 || !!pictureProblem())
	);
}

/** What this device can't do to its camera's picture, though its owner asked. */
export function pictureProblem(): string | undefined {
	if (blur.failed) return t('voice.blur.failed');
	return centre.failed ? t('voice.centre.failed') : undefined;
}
