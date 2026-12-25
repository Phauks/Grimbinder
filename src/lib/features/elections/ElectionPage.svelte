<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { playOn, type PlayOn } from './play-on.svelte.ts';
	import RoomElection from './RoomElection.svelte';
	import SharedElection from './SharedElection.svelte';
	import { sharedElection } from './shared-election.svelte.ts';

	/**
	 * An election game's own screen, which New game's Create opens (Trevor, 2026-12-18: New game
	 * only picks the game). Its setup asks how the table plays: each player on their own device,
	 * the room holding the hidden cards, or this device passed round ("Design for multiple
	 * options"). A phone sent here by Join game has the room's code in the hash and plays in it.
	 */
	interface Props {
		game: string;
	}

	let { game }: Props = $props();

	const joined = $derived(normaliseRoomCode(page.url.hash.slice(1)));
	/**
	 * Made here, not in a `$derived`, which doesn't follow state made inside it; a page is for
	 * one game.
	 */
	const store = untrack(() => sharedElection(game));
	const sharedGame = $derived(store.shared);
	const options = $derived<{ value: PlayOn; label: string }[]>([
		{ value: 'own', label: t('elections.playOn.own') },
		{ value: 'shared', label: t('elections.playOn.shared') }
	]);
</script>

{#snippet choose()}
	<!-- A card on the setup's own page; at the room's table it is a line of the pane. -->
	<PageSection title={t('elections.playOn')} card={!!sharedGame || playOn.value === 'shared'}>
		<Select
			label={t('elections.playOn')}
			hideLabel
			value={playOn.value}
			{options}
			onChange={(v) => playOn.set(v)}
			testid="election-play-on"
		/>
	</PageSection>
{/snippet}

{#if joined}
	<RoomElection {game} {joined} />
{:else if sharedGame || playOn.value === 'shared'}
	<SharedElection {game} playOn={choose} />
{:else}
	<RoomElection {game} playOn={choose} />
{/if}
