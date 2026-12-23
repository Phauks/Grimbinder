<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';

	/**
	 * The players round the table, the first part of every game's own setup screen: each a seat
	 * disc, as in the name pick (Trevor, 2026-12-18, "The name slots look really bad"), with one
	 * field to add the next. Tapping a disc renames or removes that player.
	 */
	interface Props {
		players: string[];
	}

	let { players = $bindable() }: Props = $props();

	const MAX_NAME = 24;

	// A setup saved before kept empty places for names to come; those go.
	$effect.pre(() => {
		if (players.some((name) => !name.trim())) players = players.filter((name) => name.trim());
	});

	let adding = $state('');
	let open = $state(false);
	let editing = $state(0);
	let draft = $state('');

	function add() {
		const name = adding.trim();
		if (name) {
			players = [...players, name];
			adding = '';
		}
		// The field keeps the keyboard up for the next name.
		return false;
	}

	function edit(seat: number) {
		editing = seat;
		draft = players[seat] ?? '';
		open = true;
	}

	function rename() {
		const name = draft.trim();
		if (name) players = players.with(editing, name);
		open = false;
	}

	function remove() {
		players = players.filter((_, seat) => seat !== editing);
		open = false;
	}
</script>

<PageSection title={t('word-games.players')}>
	<div class="players" data-testid="word-game-players">
		{#if players.length}
			<div class="seats">
				{#each players as name, seat (seat)}
					<button
						type="button"
						class="seat"
						aria-label={name}
						data-testid="word-game-player"
						onclick={() => edit(seat)}
					>
						<SeatDisc size={56} {name} number={seat + 1} avatar="initials" />
					</button>
				{/each}
			</div>
		{:else}
			<NoneState icon="players" text={t('none.players')} />
		{/if}
		<TextField
			label={t('word-games.addPlayer')}
			hideLabel
			placeholder={t('word-games.addPlayer')}
			bind:value={adding}
			maxlength={MAX_NAME}
			enterkeyhint="enter"
			oncommit={add}
			testid="word-game-add-player"
		>
			{#snippet end()}
				<IconButton
					icon="add"
					label={t('word-games.addPlayer')}
					disabled={!adding.trim()}
					onclick={add}
				/>
			{/snippet}
		</TextField>
	</div>
</PageSection>

<Dialog bind:open title={t('word-games.player', { number: editing + 1 })}>
	<div class="name">
		<TextField
			label={t('word-games.name')}
			bind:value={draft}
			maxlength={MAX_NAME}
			oncommit={rename}
			testid="word-game-player-name"
		/>
	</div>
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={rename} disabled={!draft.trim()}>
			{#snippet start()}
				<DeleteButton
					label={t('word-games.removePlayer', { number: editing + 1 })}
					onclick={remove}
				/>
			{/snippet}
		</ModalActions>
	{/snippet}
</Dialog>

<style>
	.players {
		display: grid;
		gap: var(--space-3);
	}
	/* The name pick's grid: every name in view at once, 15 on a phone. */
	.seats {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(4.25rem, 1fr));
		justify-items: center;
		gap: var(--space-4) var(--space-2);
		padding-top: var(--space-2);
	}
	.seat {
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	/* A player's name is in the player font, as on their seat. */
	.players :global(input),
	.name :global(input) {
		font-family: var(--font-player);
	}
</style>
