<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { ownFilePreview } from '#lib/core/sync/room-art.ts';
	import type { WorkshopItem, WorkshopVersion } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { shortJson } from '#lib/core/text/short-json.ts';
	import { formatBytes } from '#lib/i18n/bytes.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import FileView from '#lib/ui/primitives/FileView.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import ModeInspectDialog from '#lib/features/modes/ModeInspectDialog.svelte';
	import { readGameModeFile, readSpecialRuleFile } from '#lib/core/modes/kept-files.ts';
	import type { GameMode, SpecialRule } from '#lib/core/modes/index.ts';
	import { fetchItemFile } from './workshop-api.ts';
	import { kindIcon } from './workshop-text.ts';

	/**
	 * The Files tab (round 2, Trevor 2026-12-18): what a version is made of, looked at without
	 * downloading it (it isn't counted, and nothing reaches the Library). Only versions whose
	 * files are still kept are offered. Nothing a file links to is loaded.
	 */
	interface Props {
		item: WorkshopItem;
		versions: readonly WorkshopVersion[];
		hidden: boolean;
	}
	let { item, versions, hidden }: Props = $props();

	interface ItemFile {
		name: string;
		what: string;
		text: string;
		/** The item itself, not the tests beside it. */
		main?: true;
	}

	const kept = $derived(versions.filter((v) => v.kept));
	let picked = $state<number>();
	const version = $derived(picked ?? item.version);
	const options = $derived(
		kept.map((v) => {
			const words = {
				version: versionLabel(v.version),
				date: intl.date(v.at, { dateStyle: 'medium' })
			};
			return {
				value: String(v.version),
				label:
					v.version === item.version
						? t('workshop.file.latest', words)
						: t('workshop.file.version', words)
			};
		})
	);

	/** "Lantern Festival" as a file name: `lantern-festival`. */
	const slug = $derived(
		item.name
			.toLowerCase()
			.replace(/[^\p{L}\p{N}]+/gu, '-')
			.replace(/^-|-$/g, '') || item.kind
	);

	/** The version's files; an error's words once they can't load. */
	async function load(id: string, wanted: number): Promise<ItemFile[]> {
		const { file, tests } = await fetchItemFile(id, wanted);
		const kind = t(`workshop.kind.${item.kind}`);
		const main = {
			name: `${slug}.json`,
			what: t('workshop.file.main', { kind }),
			text: shortJson(file),
			main: true as const
		};
		if (tests === undefined) return [main];
		const own = {
			name: `${slug}.tests.json`,
			what: t('workshop.file.tests'),
			text: shortJson(tests)
		};
		return [main, own];
	}
	const files = $derived(hidden ? Promise.resolve([]) : load(item.id, version));

	let viewing = $state.raw<ItemFile>();
	let open = $state(false);
	/** The rule or mode on show, its file as it was published. */
	let inspected = $state.raw<{ mode: GameMode | SpecialRule; text: string }>();
	let inspecting = $state(false);

	/** A special rule or game mode, read; undefined for anything else, which shows as its file. */
	function modeIn(file: ItemFile): GameMode | SpecialRule | undefined {
		if (!file.main) return;
		if (item.kind === 'special-rule') {
			const read = readSpecialRuleFile(JSON.parse(file.text));
			return read.ok ? read.rule : undefined;
		}
		if (item.kind !== 'game-mode') return;
		const read = readGameModeFile(JSON.parse(file.text));
		return read.ok ? read.mode : undefined;
	}

	/** A rule or mode opens as Inspect shows it, its file closed at the end (Trevor, 2026-12-25). */
	function view(file: ItemFile) {
		const mode = modeIn(file);
		if (mode) {
			inspected = { mode, text: file.text };
			inspecting = true;
			return;
		}
		viewing = file;
		open = true;
	}
</script>

<div class="files" data-testid="workshop-files">
	<Select
		label={t('workshop.fact.version')}
		value={String(version)}
		{options}
		disabled={hidden}
		onChange={(value) => (picked = Number(value))}
	/>
	{#await files}
		<WaitingRows label={t('workshop.loading')} rows={1} />
	{:then list}
		<ul class="rows">
			{#each list as file (file.name)}
				<ItemRow
					icon={kindIcon(item.kind)}
					name={file.name}
					line={t('workshop.file.facts', {
						what: file.what,
						size: formatBytes(new Blob([file.text]).size)
					})}
					onclick={() => view(file)}
				>
					{#snippet end()}
						<IconButton
							icon="show"
							label={t('workshop.file.view', { name: file.name })}
							onclick={() => view(file)}
						/>
					{/snippet}
				</ItemRow>
			{:else}
				<li><NoneState icon="download" text={t('none.files')} /></li>
			{/each}
		</ul>
	{:catch e}
		<NoneState text={errorMessage(e)} />
	{/await}
</div>

{#if inspected}
	<ModeInspectDialog bind:open={inspecting} mode={inspected.mode} fileText={inspected.text} />
{/if}

<Dialog bind:open title={viewing?.name ?? ''} size="full">
	{#if viewing}
		<FileView
			title={viewing.name}
			text={ownFilePreview(viewing.text)}
			fileName={viewing.name}
			fileText={viewing.text}
			copyLabel={t('common.copyJson')}
			downloadLabel={t('room.own.download')}
			testid="workshop-file-text"
		/>
	{/if}
</Dialog>

<style>
	.files {
		display: grid;
		gap: var(--space-3);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
