<script lang="ts">
	import type { SteamGame } from '#lib/core/tabletop-simulator/steam-game.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import StageArt from '#lib/ui/icons/StageArt.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { offerGame } from './game-bytes.ts';
	import { downloadSteamGame } from './steam-games.ts';

	/** The game a Steam link names, to check it is the right one before it is downloaded. */
	interface Props {
		open: boolean;
		game: SteamGame;
		onproblem: (problem: unknown) => void;
	}
	let { open = $bindable(), game, onproblem }: Props = $props();

	let have = $state(0);
	let getting = $state.raw<AbortController>();
	let noPicture = $state(false);

	async function get() {
		const stop = (getting = new AbortController());
		have = 0;
		try {
			const bytes = await downloadSteamGame(game, stop.signal, (bytes) => (have = bytes));
			offerGame(bytes);
			open = false;
		} catch (e) {
			if (!stop.signal.aborted) onproblem(e);
		} finally {
			getting = undefined;
		}
	}
	$effect(() => () => getting?.abort());
</script>

<Dialog bind:open title={game.name || t('table-import.unnamed')}>
	{#snippet headActions()}
		<IconButton
			icon="openInNewTab"
			label={t('table-import.get.onSteam')}
			href="https://steamcommunity.com/sharedfiles/filedetails/?id={game.id}"
			rel="noopener noreferrer"
		/>
	{/snippet}
	<div class="game">
		<span class="picture">
			{#if game.picture && !noPicture}
				<img
					src={game.picture}
					alt=""
					referrerpolicy="no-referrer"
					draggable="false"
					onerror={() => (noPicture = true)}
				/>
			{:else}<StageArt icon="random" />{/if}
		</span>
		<p>
			{t('table-import.get.updated', {
				date: intl.date(game.updated, { dateStyle: 'medium' })
			})} · {formatBytes(game.size)}
		</p>
		<!-- Always there, so nothing moves once it starts. -->
		<Meter {have} of={game.size} />
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void get()}
			confirmLabel={t('table-import.get.get')}
			confirmIcon="download"
			disabled={!!getting}
		/>
	{/snippet}
</Dialog>

<style>
	.game {
		display: grid;
		gap: var(--space-3);
	}
	.picture {
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--radius-md);
		background: var(--artwork-ground);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
