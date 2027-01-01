<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { camerasSeenOutside } from './where.ts';

	/** Told to the people in a place or a private talk while everyone elsewhere sees their cameras. */
	interface Props {
		call: VoiceCall;
		of: 'place' | 'talk';
	}
	let { call, of }: Props = $props();
</script>

{#if camerasSeenOutside(call, of)}<div class="seen" data-testid="seen-outside">
		<Icon name="show" />{t('voice.place.seenOutside')}
	</div>{/if}

<style>
	.seen {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--on-surface);
		white-space: nowrap;
	}
</style>
