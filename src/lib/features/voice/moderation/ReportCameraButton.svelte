<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { isStoryteller } from '#lib/core/sync/room-voice.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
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
	 * phone is out of the call. A screen someone shares is reported the same way.
	 */
	interface Props {
		call: VoiceCall;
		member: string;
		name: string;
		/** The screen they share, rather than their camera. */
		screen?: true;
	}
	let { call, member, name, screen }: Props = $props();
	let asking = $state(false);
	/** A voice channel has no Storyteller to judge it, so it goes to the app's admins (ReportDialog). */
	const channel = gameCallOf()?.channel;
	const shown = $derived(
		!isStoryteller(member) && (channel || !call.moderation.all) && !call.moderation.removed
	);
	const done = $derived(screen ? call.screen.reported : call.reported.includes(member));
	const text = $derived(
		screen
			? ({
					button: 'voice.screen.report',
					done: 'voice.screen.reported',
					ask: 'voice.screen.ask',
					explain: 'voice.screen.explain'
				} as const)
			: ({
					button: 'voice.report.button',
					done: 'voice.report.done',
					ask: 'voice.report.ask',
					explain: 'voice.report.explain'
				} as const)
	);
</script>

{#if shown}
	<IconButton
		outlined
		icon="reportCamera"
		label={t(done ? text.done : text.button, { name })}
		disabled={done}
		data-testid={screen ? 'report-screen' : 'report-camera'}
		onclick={() => (channel ? channel.report(member) : (asking = true))}
	/>
	<ConfirmDialog
		bind:open={asking}
		title={t(text.ask)}
		onConfirm={() => (screen ? call.screen.report() : call.reportCamera(member))}
	>
		<p class="who"><PlayerBadge name={name as PlayerName} /></p>
		<p>{t(text.explain)}</p>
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
