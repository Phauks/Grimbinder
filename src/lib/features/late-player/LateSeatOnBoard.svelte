<script lang="ts">
	/*
	 * Add late player on the grimoire (Trevor, 2026-10-30): the modal's Choose seat brings the
	 * Storyteller here to tap where that late player sits, and the modal opens again over the
	 * board with everything kept. Once the draw is done, the ⋯ menu starts it here (`start`).
	 */
	import { shownGameScript } from '#lib/features/scripts/shown-script.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { loadOfficialData, officialData } from '#lib/features/characters/game-data.svelte.ts';
	import type { Grimoire } from '#lib/features/grimoire/grimoire.svelte.ts';
	import { resolve } from '$app/paths';
	import { replaceState } from '$app/navigation';
	import { onMount } from 'svelte';
	import { LATE_PLAYER_HASH } from './late-player.ts';
	import { lateDraft } from './late-draft.svelte.ts';

	interface Props {
		grimoire: Grimoire;
		/**
		 * The board's own Add a seat: tap between two players, then `add` runs with the spot.
		 * `pending` shows the late players already placed (Trevor, 2026-10-31).
		 */
		place: (
			add: (position: number) => void,
			pending: readonly { position: number; name: string }[]
		) => void;
	}

	let { grimoire, place }: Props = $props();

	let open = $state(false);
	/** Opened once: its code downloads then, not with the board. */
	let used = $state(false);
	$effect(() => {
		if (open) used = true;
	});

	const game = $derived(grimoire.game);
	const script = $derived(
		officialData.current ? shownGameScript(game.script, officialData.current) : undefined
	);
	const lookup = (id: string) =>
		grimoire.open.characters.get(id) ?? officialData.current?.byId.get(id);

	/** A new draft, from the board's ⋯ menu once the draw is done (Trevor, 2026-11-15). */
	export function start() {
		lateDraft.start();
		open = true;
	}

	function choose(index: number) {
		open = false;
		const pending = lateDraft.players.flatMap((p, i) =>
			i !== index && p.position !== undefined
				? [{ position: p.position, name: p.name.trim() || t('late-player.newSeat') }]
				: []
		);
		place((position) => {
			const player = lateDraft.players[index];
			if (player) player.position = position;
			open = true;
		}, pending);
	}

	onMount(() => {
		void loadOfficialData();
		if (location.hash !== LATE_PLAYER_HASH) return;
		replaceState(resolve('/game/[gameId]', { gameId: game.gameId }), {});
		if (!game.bag) return;
		if (!lateDraft.players.length) lateDraft.start();
		choose(lateDraft.placing ?? 0);
	});
</script>

{#if used && script && officialData.current}
	{#await import('./LateSeatDialog.svelte') then { default: LateSeatDialog }}<LateSeatDialog
			bind:open
			bind:players={lateDraft.players}
			{game}
			onAddAnother={() => lateDraft.add()}
			onPlace={choose}
			scriptCharacters={script.characters}
			official={officialData.current.characters}
			{lookup}
			send={(command) => grimoire.run(command)}
		/>{/await}
{/if}
