<script lang="ts">
	/*
	 * The bag draw's Add late player (Trevor, 2026-10-30): its modal, started from the draw's ⋯
	 * (Trevor, 2026-12-18: three header icons at most) through `start` and `usable`. Choose seat
	 * goes to the grimoire to tap where that player sits, and the modal opens again there
	 * (LateSeatOnBoard).
	 */
	import { type Character, type CharacterId } from '#lib/core/data/index.ts';
	import { shownGameScript } from '#lib/features/scripts/shown-script.ts';
	import type { Command } from '#lib/core/engine/index.ts';
	import type { Game } from '#lib/core/model/index.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import LateSeatDialog from './LateSeatDialog.svelte';
	import { lateDraft } from './late-draft.svelte.ts';
	import { latePlayerHref } from './late-player.ts';

	interface Props {
		game: Game;
		/** The game's own characters (homebrew included). */
		lookup?: ReadonlyMap<CharacterId, Character>;
		send: (command: Command) => boolean;
	}

	let { game, lookup, send }: Props = $props();

	let open = $state(false);
	onMount(() => void loadOfficialData());
	const script = $derived(
		officialData.current ? shownGameScript(game.script, officialData.current) : undefined
	);
	const find = (id: CharacterId) => lookup?.get(id) ?? officialData.current?.byId.get(id);

	const canStart = $derived(!!game.bag && !!script && game.pastDays.length === 0);
	/** Whether a late player can be added now. */
	export function usable(): boolean {
		return canStart;
	}
	export function start() {
		if (!canStart) return;
		lateDraft.start();
		open = true;
	}

	function choose(index: number) {
		lateDraft.placing = index;
		void goto(latePlayerHref(game.gameId));
	}
</script>

<!-- After night 1 starts a late arrival is a Traveller (https://wiki.bloodontheclocktower.com/Travellers). -->
{#if script && officialData.current}
	<LateSeatDialog
		bind:open
		bind:players={lateDraft.players}
		{game}
		onAddAnother={() => lateDraft.add()}
		onPlace={choose}
		scriptCharacters={script.characters}
		official={officialData.current.characters}
		lookup={find}
		{send}
	/>
{/if}
