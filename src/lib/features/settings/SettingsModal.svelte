<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { tick } from 'svelte';
	import { locale, say, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BackButton from '#lib/ui/primitives/BackButton.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import {
		groupedSections,
		sectionLabel,
		settingsHeaderButtons,
		settingsSections
	} from './registry.ts';
	import './sections/index.ts';
	import { settingsDialog } from './settings-dialog.svelte.ts';
	import { installApp } from './install-app.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import { searchSettings, type SettingEntry } from './settings-search.ts';
	import { readSettings, revealSetting } from './settings-search-dom.ts';

	const all = $derived(settingsSections());
	// App settings first, then the games' (Trevor, 2026-12-18).
	const groups = $derived(groupedSections(all));
	const sections = $derived(groups.flatMap((g) => g.sections));
	const buttons = settingsHeaderButtons();
	// Wide screens always show a section (the first by default); narrow screens show the list
	// until a section is picked, then drill in with a Back button.
	const active = $derived(all.find((s) => s.id === settingsDialog.section) ?? sections[0]);

	// Each section opens at its top, not at the last section's scroll position (Trevor,
	// 2026-10-16); the section list keeps its own scroll.
	let content = $state<HTMLElement>();
	let confirmReset = $state(false);
	const activeLabel = $derived(active ? sectionLabel(active.label, say) : '');
	$effect(() => {
		void active?.id;
		if (content) content.scrollTop = 0;
	});

	// Search across every section (Trevor, 2026-10-27). The settings are read from the
	// sections themselves, drawn once out of sight when a search starts, so a result is always
	// what Settings shows, in the language in use; read again after a language change.
	let query = $state('');
	let found = $state<SettingEntry[] | null>(null);
	let indexHost = $state<HTMLElement>();
	const searching = $derived(query.trim() !== '');
	const results = $derived(found ? searchSettings(found, query) : []);
	$effect(() => {
		void locale.current;
		found = null;
	});
	$effect(() => {
		if (settingsDialog.open) return;
		query = '';
		found = null;
		settingsDialog.reveal = null;
	});
	$effect(() => {
		const host = indexHost;
		if (host) void tick().then(() => (found = readSettings(host)));
	});

	// A setting asked for by name (`showSetting`), once its section has drawn.
	$effect(() => {
		const label = settingsDialog.reveal;
		const host = content;
		const section = active?.id;
		if (!label || !host || !section || section !== settingsDialog.section) return;
		settingsDialog.reveal = null;
		const entry = { section, sectionLabel: activeLabel, label, index: -1 };
		void tick().then(() => revealSetting(host, entry));
	});

	async function pick(entry: SettingEntry) {
		settingsDialog.section = entry.section;
		await tick();
		if (content) await revealSetting(content, entry);
	}
</script>

<Dialog bind:open={settingsDialog.open} title={t('settings.title')} size="full">
	{#snippet headActions()}
		{#each buttons as HeaderButton, index (index)}<HeaderButton />{/each}
	{/snippet}
	<div
		class="layout"
		data-view={settingsDialog.only ? 'only' : settingsDialog.section ? 'section' : 'list'}
	>
		{#if !settingsDialog.only}<div class="side" {@attach moreGlow}>
				<div class="search">
					<SearchField
						bind:value={query}
						label={t('settings.search')}
						placeholder={t('settings.search')}
						testid="settings-search"
					/>
				</div>
				<nav aria-label={t('settings.sections')}>
					{#if searching}
						<ul aria-label={t('settings.searchResults')} data-testid="settings-results">
							{#each results as entry (`${entry.section}:${entry.index}`)}
								<li>
									<button onclick={() => void pick(entry)}>
										{#each sections.filter((s) => s.id === entry.section) as where (where.id)}<Icon
												name={where.icon}
											/>{/each}
										<span class="label"
											>{entry.label}<span class="where">{entry.sectionLabel}</span></span
										>
										<span class="chevron"><Icon name="forward" /></span>
									</button>
								</li>
							{:else}
								<NoneState
									as="li"
									icon={found ? 'search' : undefined}
									text={found ? t('none.matches') : ''}
								/>
							{/each}
						</ul>
					{:else}{#each groups as { group, sections: inGroup } (group)}
							<p class="group" id="settings-group-{group}">{t(`settings.group.${group}`)}</p>
							<ul aria-labelledby="settings-group-{group}">
								{#each inGroup as section (section.id)}
									<li>
										<button
											aria-current={section.id === active?.id ? 'page' : undefined}
											onclick={() => (settingsDialog.section = section.id)}
										>
											<Icon name={section.icon} />
											<span class="label">{sectionLabel(section.label, say)}</span>
											<span class="chevron"><Icon name="forward" /></span>
										</button>
									</li>
								{/each}
							</ul>
						{/each}{/if}
					<!-- At the very bottom (Trevor, 2026-10-20), only where the browser can install it. -->
					{#if installApp.route}<div class="install">
							<Button icon="installApp" onclick={() => installApp.start()}
								>{t('settings.installApp')}</Button
							>
						</div>{/if}
				</nav>
			</div>{/if}
		{#if active}
			<section
				class="content"
				{@attach moreGlow}
				bind:this={content}
				aria-labelledby="settings-section-title"
			>
				<!-- One sticky row: back icon, then the section's name (Trevor, 2026-10-17). -->
				<div class="heading">
					{#if !settingsDialog.only}<BackButton
							class="back"
							label={t('settings.allSettings')}
							hideLabel
							onclick={() => (settingsDialog.section = null)}
						/>{/if}
					<h2 id="settings-section-title">{activeLabel}</h2>
					{#if active.headingAction}<active.headingAction />{/if}
					<!-- Resets this section only (Trevor, 2026-10-18), in the header like other item
					     controls; red, and confirmed first. -->
					{#if active.reset}<span class="reset-section"
							><IconButton
								icon="reset"
								label={t('settings.resetSection', { section: activeLabel })}
								onclick={() => (confirmReset = true)}
							/></span
						>{/if}
				</div>
				<active.component {...active.props} />
			</section>
		{/if}
	</div>
	{#if searching && !found}<div class="index" hidden inert bind:this={indexHost}>
			{#each sections as section (section.id)}
				<div data-section={section.id} data-section-label={sectionLabel(section.label, say)}>
					<section.component {...section.props} />
				</div>
			{/each}
		</div>{/if}
</Dialog>

<ConfirmDialog
	bind:open={confirmReset}
	title={t('settings.resetSectionTitle', { section: activeLabel })}
	danger
	onConfirm={() => {
		active?.reset?.();
		confirmReset = false;
	}}
>
	<p>{t('settings.resetSectionText')}</p>
</ConfirmDialog>

<style>
	.layout {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: calc(12 * var(--u)) 1fr;
		gap: var(--space-4);
		margin-top: var(--space-3);
	}
	/* The search over the section list, scrolling as one column. */
	.side {
		overflow-y: auto;
		border-right: 1px solid var(--border);
		padding-right: var(--space-3);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	nav button {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: 0;
		/* A line under every section, as on phones, so each name reads as its own row
		   (Trevor, 2026-10-24). */
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: none;
		color: var(--on-surface);
		font-family: var(--font-control);
		text-align: left;
	}
	@media (hover: hover) and (pointer: fine) {
		nav button:not([aria-current='page']):hover {
			background: var(--surface-hover);
		}
	}
	/* Wide windows: room for every section name on one line. */
	@media (min-width: 64rem) {
		.layout {
			grid-template-columns: calc(15 * var(--u)) 1fr;
		}
	}
	/* One section on its own, opened from where it is used: no section list. */
	.layout[data-view='only'] {
		grid-template-columns: 1fr;
	}
	nav button[aria-current='page'] {
		background: var(--surface-selected);
		box-shadow: inset 3px 0 0 var(--accent-edge);
	}
	.label {
		flex: 1;
	}
	/* A part of the list's name, as the app menu names its parts. */
	.group {
		margin: var(--space-3) 0 var(--space-1);
		padding: 0 var(--space-3);
		font-size: 0.8rem;
		color: var(--on-surface-muted);
	}
	.group:first-child {
		margin-top: 0;
	}
	/* The search stays above the list while it scrolls; room is kept above it for the
	   profile card. */
	.search {
		position: sticky;
		top: 0;
		z-index: var(--z-pinned);
		padding-bottom: var(--space-2);
		background: var(--dialog-background);
	}
	/* A result: the setting's name, and under it the section it is in. */
	.where {
		display: block;
		font-size: 0.8rem;
		color: var(--on-surface-muted);
	}
	nav button:has(.where) {
		padding-block: var(--space-1);
	}
	/* The setting a result opened, marked for a moment so the eye lands on it. */
	.content :global([data-search-hit]) {
		background: var(--surface-selected);
		transition: background var(--duration-slow);
	}
	.install {
		margin-top: var(--space-4);
	}
	.chevron,
	.heading > :global(.back) {
		display: none;
	}
	.content {
		min-width: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding-bottom: var(--space-6);
	}
	/* Same height with or without a heading action, so sections line up. It stays at the top
	   while the section scrolls, with a sticky preview held just below it. */
	.content {
		--settings-heading-height: calc(var(--tap-target) + var(--space-3));
		/* A closing group's header pins just under the section's own heading. */
		--pin-top: var(--settings-heading-height);
	}
	.heading {
		position: sticky;
		top: 0;
		z-index: var(--z-pinned-bar);
		display: flex;
		box-sizing: border-box;
		height: var(--settings-heading-height);
		align-items: center;
		gap: var(--space-2);
		padding-bottom: var(--space-3);
		background: var(--dialog-background);
	}
	h2 {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: 1.2rem;
	}
	.reset-section :global(.icon-button) {
		color: var(--evil-text);
	}

	/* Narrow screens: a two-step drill-in instead of side by side. */
	@media (max-width: 40rem) {
		.layout {
			grid-template-columns: 1fr;
		}
		.side {
			border-right: 0;
			padding-right: 0;
		}
		nav button[aria-current='page'] {
			background: none;
			box-shadow: none;
		}
		.chevron {
			display: inline-block;
			color: var(--on-surface-muted);
		}
		.layout[data-view='list'] .content,
		.layout[data-view='section'] .side {
			display: none;
		}
		.heading > :global(.back) {
			display: inline-flex;
		}
	}
</style>
