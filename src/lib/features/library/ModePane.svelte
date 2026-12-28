<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { isTableFile } from '#lib/core/modes/index.ts';
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ModeAbout from '#lib/features/modes/ModeAbout.svelte';
	import ModeInspectDialog from '#lib/features/modes/ModeInspectDialog.svelte';
	import ShareModeDialog from '#lib/features/modes/ShareModeDialog.svelte';
	import { modeFileText } from '#lib/features/modes/mode-share.ts';
	import { shownAbout } from '#lib/features/modes/shown-about.ts';
	import { itemTests } from '#lib/features/modes/item-tests.svelte.ts';
	import { designerKey, modeJson, type DesignerFile } from './mode-items.ts';
	import { downloadFile, fileNameFor } from '#lib/ui/download.ts';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { forgetLanguages } from '#lib/features/workshop/workshop-downloads.svelte.ts';
	import PublishDialog from '#lib/features/workshop/PublishDialog.svelte';
	import { entry, languagesEntry, type ItemActions } from './item-actions.ts';
	import ItemPane from './ItemPane.svelte';
	import LabelRows from './LabelRows.svelte';
	import { playFile } from './play-file.ts';
	import { removeMode } from './remove-item.ts';

	/**
	 * A game, game mode or special rule added on this device, in the Library's pane (Trevor,
	 * 2026-11-01: mode files in the Library like scripts and characters): its About, and the
	 * same Inspect, Share and Delete as New game and Special rules (a whole game has no Inspect
	 * or share link yet). Play opens New game with it chosen. Edit opens it in the Game
	 * designer, which is also where its name changes, so the file and the Library agree. Publish
	 * sends its own tests too.
	 */
	interface Props {
		open?: boolean;
		mode: DesignerFile;
		inline: boolean;
	}

	let { open = $bindable(false), mode, inline }: Props = $props();

	/** The game mode or special rule it is; undefined for a whole game. */
	const addOn = $derived(mode.kind === 'game' ? undefined : mode);
	/** A game played with characters round a board, which can go to Tabletop Simulator. */
	const board = $derived(mode.kind === 'game' && !isTableFile(mode) ? mode : undefined);
	const itemKey = $derived(designerKey(mode));
	let inspecting = $state(false);
	let sharing = $state(false);
	let deleting = $state(false);
	let publishing = $state(false);
	let exporting = $state(false);

	/** The Game designer opens one of this device's own from its id in the hash. */
	function edit() {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved; only the hash is added
		void goto(`${resolve('/game-designer')}#edit=${encodeURIComponent(mode.id)}`);
	}

	function download() {
		downloadFile(fileNameFor(mode.name, mode.id), modeFileText(mode));
	}

	const actions = $derived<ItemActions>({
		main: entry('play', () => void playFile(mode)),
		edit: entry('edit', edit),
		more: [
			...(addOn
				? [entry('inspect', () => (inspecting = true)), entry('share', () => (sharing = true))]
				: []),
			entry('download', download),
			...(board ? [entry('table', () => (exporting = true))] : []),
			entry('publish', () => (publishing = true)),
			languagesEntry(itemKey),
			entry('delete', () => (deleting = true))
		]
	});
</script>

<ItemPane bind:open title={mode.name} {inline} {actions}>
	<div class="mode" data-testid="library-mode">
		<ModeAbout {mode} />
		<dl>
			<LabelRows {itemKey} />
		</dl>
	</div>
</ItemPane>

{#if addOn}
	<ModeInspectDialog bind:open={inspecting} mode={addOn} />
	<ShareModeDialog bind:open={sharing} mode={addOn} />
{/if}
{#if exporting && board}
	<LazyDialog
		load={() => import('#lib/features/tabletop-simulator/ExportTableDialog.svelte')}
		bind:open={exporting}
		game={board}
	/>
{/if}
{#if publishing}
	<PublishDialog
		bind:open={publishing}
		kind={mode.kind ?? 'game-mode'}
		{itemKey}
		file={modeJson(mode)}
		name={mode.name}
		about={mode.kind === 'game' ? mode.about : shownAbout(mode)}
		game={addOn && (addOn.games[0]?.id ?? MAIN_GAME.id)}
		tests={itemTests.of(mode.id)}
	/>
{/if}
<ConfirmDialog
	bind:open={deleting}
	title={t('modes.add.deleteConfirm', { name: mode.name })}
	danger
	onConfirm={() => {
		forgetLanguages(itemKey);
		removeMode(mode);
		open = false;
	}}
/>

<style>
	.mode {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-3);
		align-items: center;
	}
</style>
