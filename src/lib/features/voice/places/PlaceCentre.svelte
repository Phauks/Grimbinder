<script lang="ts">
	import { isStoryteller, TOWN, type VoiceRoom } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { CallFace } from '../call-faces.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import TalkWatchers from '../talks/TalkWatchers.svelte';
	import CentreOfBoard from './CentreOfBoard.svelte';
	import SeenOutside from './SeenOutside.svelte';
	import { alongAt } from './where.ts';

	/**
	 * The place this device is in, in the middle of the board, who was taken along into it, and the
	 * way back to Town. Someone taken along goes back with the player they follow.
	 */
	interface Props {
		call: VoiceCall;
		place: VoiceRoom;
		others: readonly string[];
		faces: readonly CallFace[];
	}
	let { call, place, others, faces }: Props = $props();
	const along = $derived(alongAt(call.view, place.id));
</script>

<CentreOfBoard {call} {others} {faces} testid="place-centre">
	{#snippet title()}<div class="title">
			<Icon name="places" />{place.name}<TalkWatchers {call} watchers={along} />
		</div>
		<SeenOutside {call} of="place" />{/snippet}
	{#snippet controls()}
		{#if !along.includes(call.you ?? '')}<Button
				icon="signOut"
				disabled={!!call.view?.movementLocked && !isStoryteller(call.you)}
				onclick={() => call.control({ type: 'voice-move', room: TOWN })}
				>{t('voice.place.goNamed', { name: t('voice.call.town') })}</Button
			>{/if}
	{/snippet}
</CentreOfBoard>

<style>
	.title {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.6rem;
	}
</style>
