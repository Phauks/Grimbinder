<script lang="ts">
	import ReportButton from '#lib/features/reports/ReportButton.svelte';
	import { reportWithDiagnostics } from '#lib/features/errors/report-with-diagnostics.ts';
	import { offerScriptToReports } from '#lib/features/reports/report-script.svelte.ts';
	import type { Snippet } from 'svelte';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		editionScript,
		loadScript,
		loadScriptText,
		scriptToJson,
		type GameData,
		type LoadedScript
	} from '#lib/core/data/index.ts';
	import PrintScriptButton, {
		type SourcePrint
	} from '#lib/features/player/PrintScriptButton.svelte';
	import ScriptCopy from '#lib/features/player/ScriptCopy.svelte';
	import { STANDARD } from '#lib/core/modes/index.ts';
	import { scriptSpecialRules } from '#lib/core/modes/script-files.ts';
	import { sheetRules } from '#lib/features/modes/sheet-rules.ts';
	import Spinner from '#lib/ui/primitives/Spinner.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ScriptSourceButton from './ScriptSourceButton.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { useGameWords } from '#lib/features/reference/game-words.svelte.ts';
	import { rowSourceLabel } from './picker-columns.ts';
	import { compareVersions } from '#lib/core/connectors/connector-versions.ts';
	import { scriptPageUrl } from './botcscripts-address.ts';
	import { fetchRemote, isRemote, remotePreviews } from './remote-previews.svelte.ts';
	import { siteScript, siteTarget, siteVersions } from './site-versions.svelte.ts';
	import { playScript, recentScripts } from './current-script.svelte.ts';
	import {
		describeSource,
		reloadSavedScript,
		sourcePage,
		type ScriptSource
	} from './saved-scripts.ts';
	import ScriptChecks from './ScriptChecks.svelte';
	import ScriptDetails, { type ScriptFact } from './ScriptDetails.svelte';
	import { findSaved, type ScriptListing } from './script-providers.ts';
	import ShareControl from './ShareControl.svelte';
	import { shareTargetFor, type Shareable, type ShareTarget } from './share-codes.ts';

	/**
	 * One script's details, the same wherever a script is looked at (Trevor, 2026-10-17: the
	 * Library shows exactly what Search shows): source, name, the main info with versions and
	 * checks, Play, Print and Share, then the script as players see it. Pages add their own
	 * rows (`labels`) and buttons (`extraActions`).
	 */
	interface Props {
		/** The script to show; another BotC Scripts version can be chosen in the details. */
		listing: ScriptListing | undefined;
		data: GameData | undefined;
		/** Told the listing actually shown: `listing`, or the version chosen in the details. */
		onshown?: (shown: ScriptListing | undefined) => void;
		/** Whether the shown script is saved, when the page knows sooner than the store. */
		saved?: boolean;
		/** Shares something other than the saved script, e.g. a profile script. */
		share?: () => Promise<ShareTarget>;
		busy?: boolean;
		/** Above the heading, e.g. Back; given, the heading and name stay pinned. */
		lead?: Snippet;
		/** More rows of the main info (`dt`/`dd` pairs), after the checks: e.g. Folder, Tags. */
		labels?: Snippet;
		/** More buttons in the action row, after Play, Print and Share. */
		extraActions?: Snippet;
		/**
		 * `details` leaves out the name and the buttons, which the Library's pane draws over it
		 * (Trevor, 2026-12-23); `nothing` keeps only what the buttons open, for a Library row's ⋯.
		 * Both are worked through `playable`, `play`, `print` and `share`.
		 */
		show?: 'all' | 'details' | 'nothing';
	}

	let {
		listing,
		data,
		onshown,
		saved,
		share: ownShare,
		busy = false,
		lead,
		labels,
		extraActions,
		show = 'all'
	}: Props = $props();

	// ---- Versions: BotC Scripts (and the World Cups, which load from it) and connectors have them ----

	/** The script on its own site, with its version, when it came from one that has versions. */
	const base = $derived.by(() => {
		const row = listing?.row;
		if (!listing || !row) return undefined;
		if (listing.target.kind === 'json') return siteScript(listing.target.source);
		// Known once the script has loaded.
		if (listing.target.kind === 'connector' || listing.target.kind === 'linked') {
			return siteScript(remotePreviews.get(listing.target)?.source);
		}
		if (row.number !== undefined && row.version !== undefined) {
			return siteScript({ kind: 'botcscripts', scriptId: row.number, version: row.version });
		}
		return siteScript(findSaved(recentScripts.list, listing)?.source);
	});
	const baseKey = $derived(base && JSON.stringify(base.ref));
	$effect(() => {
		if (baseKey !== undefined && show !== 'nothing') {
			untrack(() => base && void siteVersions.load(base.ref));
		}
	});
	const versionList = $derived(base && siteVersions.get(base.ref));
	/** Another version chosen in the details, for the row it was chosen on. */
	let picked = $state<{ key: string; version: string } | undefined>();
	const pickedVersion = $derived(
		listing && picked?.key === listing.row.key ? picked.version : undefined
	);
	/** The chosen version as a row of its own: previewed, saved and shared as that version. */
	const versionListing = $derived.by((): ScriptListing | undefined => {
		if (!listing || !base || !pickedVersion || pickedVersion === base.version) return undefined;
		const { ref } = base;
		const target = siteTarget(ref, pickedVersion);
		const source = target.kind === 'connector' && remotePreviews.get(target)?.source;
		return {
			row: {
				...listing.row,
				key: `site-version:${baseKey}:${pickedVersion}`,
				source: ref.site,
				number: ref.number,
				version: pickedVersion,
				// A connector's site says where the version's page is once it is fetched.
				page:
					ref.site === 'botc'
						? scriptPageUrl(ref.number, pickedVersion)
						: source
							? sourcePage(source)
							: undefined
			},
			target
		};
	});
	const shownVersion = $derived(pickedVersion ?? base?.version ?? listing?.row.version);
	const latestVersion = $derived(versionList?.latest);
	/** A newer version than the one shown (e.g. a saved 1.2.0 when 1.3.0 is out). */
	const newer = $derived(
		latestVersion && shownVersion && compareVersions(latestVersion, shownVersion) > 0
			? latestVersion
			: undefined
	);
	function chooseVersion(version: string) {
		if (!listing) return;
		picked = { key: listing.row.key, version };
	}

	const shownListing = $derived(versionListing ?? listing);
	$effect(() => {
		const l = shownListing;
		untrack(() => onshown?.(l));
	});
	const shownSaved = $derived(
		shownListing ? findSaved(recentScripts.list, shownListing) : undefined
	);
	const isSaved = $derived(saved ?? !!shownSaved);

	// A script from a site is fetched when shown, so its abilities (and Save) don't wait on it.
	$effect(() => {
		const target = shownListing?.target;
		if (isRemote(target)) untrack(() => void fetchRemote(target).catch(() => {}));
	});

	/**
	 * The shown script as players see it (Trevor, 2026-10-16): names and abilities by type,
	 * with jinxes. A BotC Scripts row has it once its fetch arrives. Until then the space
	 * stays empty (Trevor, 2026-10-17: only the abilities, never a line of characters that
	 * then changes); only a script that can't be loaded lists its characters as badges.
	 */
	const preview = $derived.by((): LoadedScript | undefined => {
		const l = shownListing;
		if (!data || !l) return undefined;
		if (shownSaved) return reloadSavedScript(shownSaved, data);
		const target = l.target;
		switch (target.kind) {
			case 'edition':
				return editionScript(target.edition, data);
			case 'saved':
				return reloadSavedScript(target.saved, data);
			case 'json':
				return loadScript(target.json, data).script;
			case 'botcscripts':
			case 'connector':
			case 'homebrew':
			case 'bloodstar':
			case 'workshop':
			case 'linked': {
				const fetched = remotePreviews.get(target);
				return fetched && loadScriptText(fetched.text, data).script;
			}
		}
	});
	// Its types in its own game's words: a Werewolf script has Villagers, not Townsfolk.
	// The main game's words are there already. Followed by which script and game are open: the words change what a script loads as, so
	// following the loaded script itself would never end.
	const shownGame = $derived.by(() => {
		const id = show === 'nothing' || !preview ? MAIN_GAME.id : rulesetOf(preview).id;
		return id === MAIN_GAME.id ? undefined : `${id} ${shownListing?.row.key ?? ''}`;
	});
	useGameWords(() => (shownGame === undefined ? undefined : untrack(() => rulesetOf(preview))));
	// A report sent from here carries the script shown (Trevor, 2026-10-22).
	offerScriptToReports(() => preview);

	const previewPending = $derived.by(() => {
		const l = shownListing;
		if (!l || preview) return false;
		if (!data) return true;
		return isRemote(l.target) && !remotePreviews.failed(l.target);
	});

	/** Where the shown script came from, as it is recorded when played or saved. */
	const shownSource = $derived.by((): ScriptSource | undefined => {
		if (shownSaved) return shownSaved.source;
		const target = shownListing?.target;
		switch (target?.kind) {
			case 'edition':
				return { kind: 'edition' };
			case 'saved':
				return target.saved.source;
			case 'json':
				return target.source;
			case 'botcscripts':
			case 'connector':
			case 'homebrew':
			case 'bloodstar':
			case 'workshop':
			case 'linked':
				return remotePreviews.get(target)?.source;
		}
		return undefined;
	});

	/** The PDF the shown script's source publishes, for Print (Trevor, 2026-10-19): linked only. */
	const sourcePrints = $derived.by((): SourcePrint[] => {
		const listing = shownListing;
		const target = listing?.target;
		const pdf = listing?.pdf ?? (isRemote(target) ? remotePreviews.get(target)?.pdf : undefined);
		return pdf ? [{ label: t('scripts.print.sourcePdf'), url: pdf }] : [];
	});

	/** Whether the shown script has loaded, so Play, Print and Share work. */
	export const playable = (): boolean => !!preview && !!shownSource && !busy;
	/** Play: a new game with the shown script, without saving it (Trevor, 2026-10-17). */
	export async function play() {
		if (!preview || !shownSource) return;
		playScript(preview, shownSource);
		await goto(resolve('/new'));
	}

	/** The shown row's source when a connector lists it, with its version. */
	const connectorSource = $derived.by(() => {
		const target = shownListing?.target;
		const source =
			target?.kind === 'json'
				? target.source
				: target?.kind === 'connector'
					? remotePreviews.get(target)?.source
					: undefined;
		return source?.kind === 'connector' ? source : undefined;
	});
	/** Where the shown script came from, and its own page there (Trevor, 2026-10-16). */
	const origin = $derived.by(() => {
		const row = shownListing?.row;
		const rowSource: ScriptSource | undefined =
			row?.source === 'botc' && row.number !== undefined
				? { kind: 'botcscripts', scriptId: row.number, version: row.version ?? '' }
				: connectorSource;
		// A Search row keeps its own Source, saved or not (Trevor, 2026-10-19: the Save toggle
		// already shows it is saved); a Library row shows where its script came from.
		const fromLibrary = !row || row.source === 'recent' || row.source === 'profile';
		const source = fromLibrary ? (shownSaved?.source ?? rowSource) : rowSource;
		const page = (source && sourcePage(source)) ?? row?.page;
		const label = source
			? describeSource(source)
			: row
				? row.note || rowSourceLabel(row)
				: undefined;
		return { page, label };
	});

	const facts = $derived.by((): ScriptFact[] => {
		const row = shownListing?.row;
		const none = t('common.none');
		return [
			{ label: t('scripts.current.author'), value: row ? row.author || none : none },
			{ label: t('scripts.column.type'), value: row ? t(`scripts.kind.${row.kind}`) : none },
			{
				label: t('scripts.current.source'),
				value: origin.label ?? none,
				href: origin.page
			}
		];
	});

	// A script shares before it is saved (Trevor, 2026-10-19): an unsaved one shares what
	// is shown, from its source (a BotC Scripts number, an edition) or as a share code.
	const shareTarget = $derived.by(() => {
		if (ownShare) return ownShare;
		const s = shownSaved;
		if (isSaved && s && s.scriptId !== 'unsaved') return () => shareTargetFor(s, location.origin);
		const shown = preview;
		const source = shownSource;
		if (!shown || !source) return undefined;
		return () =>
			shareTargetFor(
				{ edition: shown.edition, json: scriptToJson(shown), source },
				location.origin
			);
	});
	/** What the printed sheet's QR code opens (M56): the same script Share links to. */
	const printShare = $derived.by((): Shareable | undefined => {
		const s = shownSaved;
		if (isSaved && s && s.scriptId !== 'unsaved') return s;
		if (!preview || !shownSource) return undefined;
		return { edition: preview.edition, json: scriptToJson(preview), source: shownSource };
	});

	let printer = $state<PrintScriptButton>();
	let sharing = $state(false);
	export const print = (): void => printer?.open();
	export const share = (): void => void (sharing = true);
	/** The submit feedback form, started with this script. */
	export const report = (): void =>
		void reportWithDiagnostics({
			kind: 'data',
			title: preview?.name ? `${preview.name}: ` : undefined
		});
</script>

<!-- Every BotC Scripts version, newest first; "None" where the source publishes none. -->
{#snippet version()}
	{#if versionList && versionList.versions.length > 0 && shownVersion}
		<!-- Its own line, the full width: "Newer" sits under it, never squeezing it. -->
		<span class="version-pick">
			<Select
				label={t('scripts.details.version')}
				hideLabel
				value={shownVersion}
				options={versionList.versions.map((v) => ({
					value: v,
					label:
						v === latestVersion
							? t('scripts.details.latestVersion', { version: v })
							: v === base?.version && shownSaved
								? t('scripts.details.savedVersion', { version: v })
								: v
				}))}
				onChange={chooseVersion}
			/>
		</span>
	{:else}
		<span data-testid="script-version">{shownVersion ?? t('common.none')}</span>
	{/if}
	<!-- Space kept whether or not there is a newer version, so nothing moves when it arrives. -->
	<span class="newer" class:none={!newer} data-testid="newer-version">
		<Button variant="quiet" disabled={!newer} onclick={() => newer && chooseVersion(newer)}
			>{t('scripts.details.newerVersion', { version: newer ?? latestVersion ?? '' })}</Button
		>
	</span>
{/snippet}

{#snippet rows()}
	{#if data && (preview || previewPending)}
		<ScriptChecks script={preview} {data} />
	{/if}
	{@render labels?.()}
{/snippet}

{#snippet playerSheet()}
	{#if preview && data}
		<!-- Author and version are already in the details above. -->
		<ScriptCopy
			script={preview}
			byline={false}
			rules={sheetRules(STANDARD, scriptSpecialRules(preview.meta))}
		/>
	{:else}
		<!-- Never blank while a script or version loads (Trevor, 2026-10-17); it holds the
		     sheet's place, which only grows downward when the abilities arrive. -->
		<p class="loading" role="status" aria-busy="true" data-testid="script-loading">
			<span class="spin"><Spinner /></span>
			<span>{t('scripts.details.loading')}</span>
		</p>
	{/if}
{/snippet}

{#if show !== 'nothing'}
	<ScriptDetails
		heading={shownListing ? rowSourceLabel(shownListing.row) : t('scripts.current.defaultName')}
		name={shownListing?.row.name ?? ''}
		logo={shownListing?.row.logo}
		{facts}
		entries={shownListing?.row.entries ?? []}
		{data}
		sheet={preview || previewPending ? playerSheet : undefined}
		extra={rows}
		rated={{ name: preview?.meta.name ?? '', author: preview?.meta.author }}
		{lead}
		{version}
		bare={show === 'details'}
	>
		{#snippet actions()}
			<IconButton
				icon="quickPlay"
				label={t('scripts.details.play')}
				disabled={!playable()}
				onclick={() => void play()}
			/>
			{@render screens(true)}
			<ScriptSourceButton page={origin.page} source={origin.label} />
			{@render extraActions?.()}
			<ReportButton name={preview?.name} disabled={!preview} />
		{/snippet}
	</ScriptDetails>
{/if}

{#if show !== 'all'}{@render screens(false)}{/if}

<!-- Print and Share, each its button (unless they are opened from elsewhere) and its screen. -->
{#snippet screens(button: boolean)}
	<PrintScriptButton
		bind:this={printer}
		script={preview}
		version={shownVersion}
		{sourcePrints}
		share={printShare}
		{button}
	/>
	<ShareControl
		bind:open={sharing}
		what="script"
		title={shownListing?.row.name || t('scripts.current.defaultName')}
		author={preview?.meta.author}
		version={shownVersion ?? preview?.meta.version}
		logo={shownListing?.row.logo}
		target={shareTarget}
		{button}
	/>
{/snippet}

<style>
	.version-pick {
		display: block;
		width: 100%;
		max-width: 22rem;
	}
	.newer.none {
		visibility: hidden;
	}
	.loading {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: 12rem;
		margin: 0;
		color: var(--on-surface-muted);
	}
	.spin {
		display: inline-grid;
		font-size: 1.5rem;
	}
</style>
