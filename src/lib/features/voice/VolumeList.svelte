<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import SliderInput from '#lib/ui/primitives/SliderInput.svelte';
	import { LOUDEST, type CallVolumes } from './call-volumes.svelte.ts';
	import { everyoneElse } from './call-faces.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * How loud everyone else is on this device, in one list (Trevor, 2026-12-22, picked "One list
	 * for everyone"): the Storyteller first, spectators too, and whoever is talking ringed green,
	 * so the one who is too loud is easy to find. Their speaker mutes them here, or puts them
	 * back as they were sent.
	 */
	interface Props {
		call: VoiceCall;
		volumes: CallVolumes;
	}
	let { call, volumes }: Props = $props();

	const people = $derived(
		everyoneElse(call.names, call.you).map(({ id, name }) => ({
			id,
			name: (id === STORYTELLER ? t('voice.call.storyteller') : name) as PlayerName
		}))
	);
	// Read out only (aria-label): the badge beside it shows the name.
	// eslint-disable-next-line grim/names-as-badges
	const sliderName = (name: PlayerName) => t('voice.volume.of', { name });
</script>

<Collapsible
	title={t('voice.volume.title')}
	storageKey="call-volumes"
	band="fill"
	pinned={false}
	count={people.length}
>
	<ul data-testid="volume-list">
		{#each people as { id, name } (id)}
			{@const volume = volumes.of(id)}
			<li data-testid="volume-row">
				<span class="who" data-speaking={call.speaking.includes(id) || undefined}
					><PlayerBadge {name} /></span
				>
				<IconButton
					icon={volume === 0 ? 'soundOff' : 'sound'}
					label={t('voice.volume.mute', { name })}
					aria-pressed={volume === 0}
					onclick={() => volumes.set(id, volume === 0 ? 1 : 0)}
				/>
				<SliderInput
					label={sliderName(name)}
					value={volume}
					min={0}
					max={LOUDEST}
					step={0.05}
					onChange={(to) => volumes.set(id, to)}
				/>
			</li>
		{:else}<li class="none"><NoneState icon="players" text={t('none.players')} /></li>
		{/each}
	</ul>
</Collapsible>

<style>
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: 6.5rem auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-2);
	}
	.none {
		display: block;
	}
	.who {
		justify-self: start;
		max-inline-size: 100%;
		border-radius: var(--radius-full);
	}
	.who[data-speaking] {
		box-shadow: 0 0 0 calc(0.25 * var(--u)) var(--call-speaking);
	}
</style>
