<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { SteamGame } from '#lib/core/tabletop-simulator/steam-game.ts';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import ImportBoxLater from '#lib/features/scripts/ImportBoxLater.svelte';
	import { thisPlatform } from '#lib/features/voice/call-media.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { GameProblem, offerGame } from './game-bytes.ts';
	import { gamesFolder, gamesPlace, type OwnGame } from './games-folder.svelte.ts';
	import OwnGameCard from './OwnGameCard.svelte';
	import { findSteamGame } from './steam-games.ts';
	import { tableImport } from './table-import.svelte.ts';

	/**
	 * Where a Tabletop Simulator game comes from (Trevor, 2027-01-01, picked "Both A and B now"): a
	 * link to it on the Steam Workshop, the games in Tabletop Simulator's own folder on a computer,
	 * or a file. `onback` returns to the table being sorted, when there is one.
	 */
	let { onback }: { onback?: () => void } = $props();

	/** Tabletop Simulator runs on computers only. */
	const computer = thisPlatform() === 'desktop';
	const place = computer ? gamesPlace() : '';

	let importer = $state<ImportBoxLater>();
	let folderInput = $state<HTMLInputElement>();
	let link = $state('');
	let looking = $state(false);
	let opening = $state(false);
	let found = $state.raw<SteamGame>();
	let foundOpen = $state(false);
	let term = $state('');

	const games = $derived(computer ? gamesFolder.games : undefined);
	const shown = $derived(
		games?.filter((game) => game.name.toLowerCase().includes(term.trim().toLowerCase())) ?? []
	);

	function problem(e: unknown) {
		// Only what we have no words for is a fault; no file's name goes in its report.
		if (!(e instanceof GameProblem)) reportError(e, { area: 'scripts', notify: false });
		const line = e instanceof GameProblem ? e.message : t('table-import.get.unreadable');
		toast(t('table-import.get.failed'), line, 6000);
	}

	async function find() {
		if (looking) return;
		looking = true;
		try {
			found = await findSteamGame(link);
			foundOpen = true;
		} catch (e) {
			problem(e);
		} finally {
			looking = false;
		}
	}

	async function folder(another = false) {
		if (!gamesFolder.asks) return folderInput?.click();
		try {
			told(await gamesFolder.choose(another));
		} catch (e) {
			problem(e);
		}
	}
	function told(count: number | undefined) {
		if (count === 0) toast(t('table-import.get.noGames'), t('table-import.get.noGamesLine'), 6000);
	}
	async function taken(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])];
		input.value = '';
		try {
			if (files.length) told(await gamesFolder.take(files));
		} catch (e) {
			problem(e);
		}
	}

	async function open(game: OwnGame) {
		opening = true;
		try {
			offerGame(new Uint8Array(await game.file.arrayBuffer()));
		} catch (e) {
			// Steam updated or removed it while the page was open.
			problem(e instanceof DOMException ? new GameProblem(t('table-import.get.moved')) : e);
		} finally {
			opening = false;
		}
	}

	onMount(() => {
		if (computer) void gamesFolder.restore();
	});
	// A link given to Import somewhere else in the app.
	$effect(() => {
		const asked = tableImport.takeAsked();
		if (!asked) return;
		link = asked;
		void find();
	});

	const toLibrary = () => void goto(resolve('/library'));
	const more = $derived(
		computer && (games || gamesFolder.remembered)
			? [
					{
						value: 'folder',
						label: t('table-import.get.changeFolder'),
						icon: 'folder' as const,
						onSelect: (): void => void folder(true)
					},
					{
						value: 'forget',
						label: t('table-import.get.forget'),
						icon: 'remove' as const,
						onSelect: (): void => void gamesFolder.forget()
					}
				]
			: undefined
	);
</script>

<Page title={t('table-import.title')} full fill {more}>
	{#snippet actions()}
		{#if onback}<IconButton
				icon="back"
				label={t('table-import.get.back', {
					name: tableImport.table?.name || t('table-import.unnamed')
				})}
				short={t('common.back')}
				onclick={onback}
			/>{/if}
		<IconButton
			icon="uploadFile"
			label={t('table-import.get.file')}
			onclick={() => importer?.upload()}
		/>
	{/snippet}
	<div class="get">
		<form
			class="link"
			onsubmit={(event) => {
				event.preventDefault();
				void find();
			}}
		>
			<TextField
				label={t('table-import.get.link')}
				placeholder="https://steamcommunity.com/sharedfiles/filedetails/?id="
				inputmode="url"
				enterkeyhint="search"
				spellcheck={false}
				bind:value={link}
				testid="steam-link"
				oncommit={() => void find()}
			/>
			<Button icon="search" disabled={looking || !link.trim()} onclick={() => void find()}
				>{t('table-import.get.find')}</Button
			>
		</form>
		{#if games}
			<SearchField
				label={t('table-import.get.search')}
				placeholder={t('table-import.get.search')}
				bind:value={term}
			/>
			{#if shown.length}
				<ul data-testid="own-games">
					{#each shown as game (game.number)}
						<OwnGameCard {game} disabled={opening} onopen={() => void open(game)} />
					{/each}
				</ul>
			{:else}
				<NoneState icon="search" text={t(games.length ? 'none.matches' : 'none.games')} fill />
			{/if}
		{:else if computer}
			<div class="none">
				<NoneState icon="folder" text={t('table-import.get.own')} fill />
				<p>{t('table-import.get.ownLine')}</p>
				<div class="place">
					<code>{place}</code>
					<IconButton
						icon="copy"
						label={t('table-import.get.copyPlace')}
						onclick={() => void copyText(place, { failed: [t('table-import.get.copyFailed')] })}
					/>
				</div>
				<Button
					variant="accent"
					icon="folder"
					disabled={gamesFolder.busy}
					onclick={() => void folder()}
					>{t(
						gamesFolder.remembered ? 'table-import.get.openFolder' : 'table-import.get.folder'
					)}</Button
				>
			</div>
		{:else}
			<div class="none">
				<NoneState icon="uploadFile" text={t('table-import.empty')} fill />
				<p>{t('table-import.emptyLine')}</p>
			</div>
		{/if}
	</div>
</Page>

<input
	bind:this={folderInput}
	type="file"
	webkitdirectory
	hidden
	onchange={(event) => void taken(event)}
/>

<ImportBoxLater bind:this={importer} onsaved={toLibrary} onadded={toLibrary} />

{#if found}<LazyDialog
		load={() => import('./SteamGameDialog.svelte')}
		bind:open={foundOpen}
		game={found}
		onproblem={problem}
	/>{/if}

<style>
	.get {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto;
		grid-auto-rows: max-content;
		align-content: start;
		gap: var(--space-4);
		min-height: 100%;
		padding: var(--space-4);
	}
	/* What isn't there yet sits in the middle of the room that's left. */
	.get:has(> .none) {
		grid-template-rows: auto minmax(0, 1fr);
		align-content: stretch;
	}
	.link {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--space-2);
		width: min(100%, 52rem);
		margin-inline: auto;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.none {
		display: grid;
		justify-items: center;
		align-content: center;
		gap: var(--space-3);
		text-align: center;
	}
	.none p {
		margin: 0;
	}
	.place {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
	}
	code {
		overflow-wrap: anywhere;
		user-select: all;
	}
</style>
