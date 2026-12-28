/** The draft this device edits with others on the Game designer, and what it says of it. */
import { itemCallId } from '#lib/core/protocol/messages/messages-protocol.ts';
import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
import { channelNow } from '#lib/features/voice-channels/channel-now.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';
import { Together } from './together.svelte.ts';

export const sharedDraft = new Together({
	refused: (reason) => toast(t('together.refused'), t(`together.refused.${reason}`)),
	ended: (why) => toast(t('together.ended'), t(`together.ended.${why}`)),
	published: (version, name) =>
		toast(t('together.published', { name, version: versionLabel(version) })),
	called: (item) => channelNow.changed(itemCallId(item))
});
