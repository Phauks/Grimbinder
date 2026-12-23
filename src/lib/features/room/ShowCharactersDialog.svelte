<!--
	Before players see their characters, who won't see theirs on a phone, and why (Trevor,
	2026-10-31). Every Show characters button asks with it, Players' and the board's check of the
	deal, so none leaves for the draw unexplained (Trevor, 2026-12-23: "it goes back to the draw
	screen. Not sure why"). The switch is for players with no phone: on, the draw opens with a tile
	for each; off, only the phones show theirs and the Storyteller stays here.
-->
<script lang="ts">
	import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { anyNoPhone, showCharacters, showGaps } from './show-characters.ts';

	interface Props {
		open?: boolean;
		game: Game;
		characters: CharacterLookup;
		/** Runs on Confirm, once the phones show theirs. */
		onShow?: () => void;
	}

	let { open = $bindable(false), game, characters, onShow }: Props = $props();

	const gaps = $derived(showGaps(game, characters));
	const offer = $derived(anyNoPhone(game, characters));
	// With only phones missing, everyone can still see theirs, so it doesn't say otherwise.
	const title = $derived(
		gaps.every((gap) => gap.text === t('room.roles.noPhone'))
			? t('room.roles.noPhoneTitle')
			: t('room.roles.gapsTitle')
	);
	let onThisDevice = $state(true);
	$effect(() => {
		if (open) onThisDevice = true;
	});

	function confirm() {
		showCharacters(game, characters, { onThisDevice });
		onShow?.();
	}
</script>

<ConfirmDialog bind:open {title} onConfirm={confirm}>
	{#if offer}
		<div class="here">
			<Toggle
				label={t('room.roles.onThisDevice')}
				checked={onThisDevice}
				onChange={(on) => (onThisDevice = on)}
			/>
		</div>
	{/if}
	<ul class="gaps" data-testid="roles-gaps">
		{#each gaps as gap (gap.key)}
			<li data-testid="roles-gap"><PlayerBadge name={gap.name} /><span>{gap.text}</span></li>
		{/each}
	</ul>
</ConfirmDialog>

<style>
	.here {
		margin-top: var(--space-2);
	}
	.gaps {
		display: grid;
		margin: 0 0 var(--space-2);
		padding: 0;
		list-style: none;
	}
	.gaps li {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		justify-content: space-between;
		min-width: 0;
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--border);
	}
	.gaps li:last-child {
		border-bottom: none;
	}
	.gaps span {
		flex: none;
		color: var(--on-surface-muted);
	}
</style>
