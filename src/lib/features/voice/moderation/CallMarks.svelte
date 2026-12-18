<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * What the Storyteller holds against someone in the call, beside their name: a crossed mic
	 * when muted, a crossed camera when it is off (Trevor, 2026-12-17: moderation mockups OK'd).
	 * State by icon, never by colour; nothing is drawn when neither holds.
	 */
	interface Props {
		muted?: boolean;
		cameraOff?: boolean;
	}
	let { muted = false, cameraOff = false }: Props = $props();
</script>

{#if muted}<span class="mark" data-testid="call-mark-muted" title={t('voice.moderation.muted')}
		><Icon name="micOff" /><span class="visually-hidden">{t('voice.moderation.muted')}</span></span
	>{/if}{#if cameraOff}<span
		class="mark"
		data-testid="call-mark-camera-off"
		title={t('voice.moderation.cameraIsOff')}
		><Icon name="cameraOff" /><span class="visually-hidden"
			>{t('voice.moderation.cameraIsOff')}</span
		></span
	>{/if}

<style>
	.mark {
		display: inline-flex;
		flex: none;
		color: var(--on-surface-muted);
		font-size: 1.1em;
	}
</style>
