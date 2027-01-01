<script lang="ts">
	import { isCo } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { chooseOwnStream, type OwnStreamChange } from './own-stream.ts';

	/**
	 * This person's own voice and camera on the live stream: both off every game until they turn
	 * one on, which first asks that they are 18 or over. In Call, where they are kept in place and
	 * off while nobody streams, and wherever a stream asks for them.
	 */
	interface Props {
		call: VoiceCall | undefined;
	}
	let { call }: Props = $props();
	// Another Storyteller isn't on it, as the page has one place for them.
	const live = $derived(!!call?.stream?.live && !isCo(call.you));
	/** Bumped when a switch was refused, so it shows off again (the room was told nothing). */
	let refused = $state(0);
	async function choose(change: OwnStreamChange): Promise<void> {
		if (call && !(await chooseOwnStream(call, change))) refused++;
	}
</script>

<span class="own">
	{#key refused}
		<Toggle
			fromRoom
			label={t('stream.voice')}
			checked={!!call?.stream?.me.voice}
			disabled={!live}
			onChange={(voice) => void choose({ voice })}
		/>
		<Toggle
			fromRoom
			label={t('stream.camera')}
			checked={!!call?.stream?.me.camera}
			disabled={!live}
			onChange={(camera) => void choose({ camera })}
		/>
	{/key}
</span>

<style>
	.own {
		display: grid;
		gap: var(--space-2);
	}
</style>
