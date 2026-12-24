<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';

	/**
	 * A camera players reported, for the Storyteller only (Trevor, 2026-12-17: "Storyteller
	 * only", never the app's Reports page), opened from that person's ⋯ in Players: the camera as
	 * it is now, when it was reported and by how many, never by whom. The Storyteller lets it
	 * stand or turns it off; either settles it (core/sync/room-voice-moderation.ts).
	 */
	interface Props {
		call: VoiceCall;
		nameOf: (member: string) => string;
		/** Whose camera is open to judge; none closes it. */
		member?: string;
	}
	let { call, nameOf, member = $bindable() }: Props = $props();

	/** Gone once judged, here or on another of the Storyteller's devices, which closes this. */
	const report = $derived(call.moderation.reports?.find((r) => r.memberId === member));
	/** The camera as it arrives here now, when this device receives it. */
	const live = $derived(
		call.remote.find((m) => m.speaker === report?.memberId && m.kind === 'video')?.stream
	);
	const clock = $derived(new Intl.DateTimeFormat(locale.current, { timeStyle: 'short' }));

	function attach(stream: MediaStream) {
		return (el: HTMLMediaElement) => {
			el.srcObject = stream;
		};
	}
</script>

<Dialog
	bind:open={
		() => !!report,
		(on) => {
			if (!on) member = undefined;
		}
	}
	title={t('voice.report.title')}
>
	{#if report}
		<div class="opened" data-testid="camera-report-opened">
			<span class="meta">
				<PlayerBadge name={nameOf(report.memberId) as PlayerName} />
				<time class="clock" datetime={new Date(report.at).toISOString()}
					>{clock.format(report.at)}</time
				>
			</span>
			<figure class="camera">
				{#if live}
					<video
						autoplay
						playsinline
						muted
						class:mirror={call.mirrored.includes(report.memberId)}
						aria-label={t('voice.report.camera', { name: nameOf(report.memberId) })}
						{@attach attach(live)}
					></video>
				{:else}
					<NoneState as="div" icon="cameraOff" text={t('none.picture')} />
				{/if}
			</figure>
			<p class="count">{t('voice.report.count', { count: report.count })}</p>
		</div>
	{/if}
	{#snippet actions()}
		{#if report}
			{@const who = report.memberId}
			<div class="actions">
				<Button onclick={() => call.allowCamera(who)}>{t('voice.report.allow')}</Button>
				<Button variant="danger" icon="cameraOff" onclick={() => call.moderate(who, 'camera', true)}
					>{t('voice.report.turnOff')}</Button
				>
			</div>
		{/if}
	{/snippet}
</Dialog>

<style>
	.meta {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		min-width: 0;
		font-family: var(--font-control);
	}
	.clock {
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
	.opened {
		display: grid;
		gap: var(--space-2);
		color: var(--on-surface);
	}
	.camera {
		display: grid;
		place-items: center;
		margin: 0;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--surface-raised);
	}
	video {
		width: 100%;
		height: 100%;
		object-fit: cover;
	} /* As everyone else sees it: they chose Mirror my camera. */
	video.mirror {
		transform: scaleX(-1);
	}

	.count {
		margin: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
