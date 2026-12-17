<script lang="ts">
	import type { VoiceCall } from '#lib/features/voice/voice-call.svelte.ts';
	import type { ModerationAction } from '#lib/core/sync/room-voice-moderation.ts';
	import Button from '#lib/ui/primitives/Button.svelte';

	// Spike test bench for the Storyteller's call moderation (core/sync/room-voice-moderation.ts):
	// bare buttons to check it in Cloudflare. The real controls come after Trevor's pick of the
	// mockups (/mnt/project-files/online-play/moderation-mockups/).
	interface Props {
		call: VoiceCall;
		isStoryteller: boolean;
		people: string[];
		nameOf: (id: string) => string;
	}
	let { call, isStoryteller, people, nameOf }: Props = $props();

	const all = $derived(call.moderation.all);
	const has = (action: ModerationAction, id: string) => {
		const list =
			action === 'mute' ? all?.muted : action === 'camera' ? all?.cameraOff : all?.removed;
		return list?.includes(id) ?? false;
	};
	const flip = (id: string, action: ModerationAction) =>
		call.moderate(id, action, !has(action, id));
	/** What the Storyteller did to this device, in words. */
	const mine = $derived(
		[
			call.moderation.muted && 'muted',
			call.moderation.cameraOff && 'camera off',
			call.moderation.removed && 'out of the call'
		].filter(Boolean)
	);
</script>

<section data-testid="voice-moderation">
	<h2>Moderation</h2>
	{#if isStoryteller}
		<ul>
			{#each people as id (id)}
				<li data-member={id}>
					<strong>{nameOf(id)}</strong>
					<Button onclick={() => flip(id, 'mute')}>{has('mute', id) ? 'Unmute' : 'Mute'}</Button>
					<Button onclick={() => flip(id, 'camera')}
						>{has('camera', id) ? 'Camera back on' : 'Turn off camera'}</Button
					>
					<Button onclick={() => flip(id, 'remove')}
						>{has('remove', id) ? 'Let back in' : 'Take out of the call'}</Button
					>
				</li>
			{/each}
		</ul>
		<h3>Reported cameras</h3>
		<ul data-testid="voice-camera-reports">
			{#each call.moderation.reports ?? [] as report (report.memberId)}
				<li data-member={report.memberId}>
					<strong>{nameOf(report.memberId)}</strong>
					<span>{report.count}</span>
					<Button onclick={() => call.allowCamera(report.memberId)}>Let it stand</Button>
					<Button onclick={() => call.moderate(report.memberId, 'camera', true)}
						>Turn off camera</Button
					>
				</li>
			{:else}
				<li>None</li>
			{/each}
		</ul>
	{:else}
		<p data-testid="voice-moderated">{mine.length ? mine.join(', ') : 'None'}</p>
		<ul>
			{#each people as id (id)}
				<li data-member={id}>
					<strong>{nameOf(id)}</strong>
					<Button onclick={() => call.reportCamera(id)}>Report camera</Button>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-1);
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
	}
</style>
