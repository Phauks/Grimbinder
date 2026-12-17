<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * A player's flag beside a face they spotlight (Trevor, 2026-12-17: moderation mockups OK'd):
	 * asks first, then tells the Storyteller only, never the app's Reports page ("Storyteller
	 * only"). The Storyteller sees a count, never who. Once per phone: the flag stays pressed.
	 * Not offered for the Storyteller's own camera, nor on the Storyteller's phone, nor once this
	 * phone is out of the call.
	 */
	interface Props {
		call: VoiceCall;
		member: string;
		name: string;
	}
	let { call, member, name }: Props = $props();
	let asking = $state(false);
	const shown = $derived(
		member !== STORYTELLER && !call.moderation.all && !call.moderation.removed
	);
	const done = $derived(call.reported.includes(member));
</script>

{#if shown}
	<IconButton
		outlined
		icon="reportCamera"
		label={done ? t('voice.report.done', { name }) : t('voice.report.button', { name })}
		disabled={done}
		data-testid="report-camera"
		onclick={() => (asking = true)}
	/>
	<ConfirmDialog
		bind:open={asking}
		title={t('voice.report.ask')}
		onConfirm={() => call.reportCamera(member)}
	>
		<p class="who"><PlayerBadge name={name as PlayerName} /></p>
		<p>{t('voice.report.explain')}</p>
	</ConfirmDialog>
{/if}

<style>
	p {
		margin: 0;
	}
	.who {
		margin-block-end: var(--space-2);
	}
</style>
