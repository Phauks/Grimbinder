<script lang="ts">
	import {
		ELECTION_EXAMPLE,
		ELECTION_GUIDE,
		ELECTION_GUIDE_INTRO,
		GUIDE_INTRO,
		GUIDE_SECTIONS,
		GUIDE_TOP,
		MINIMAL_EXAMPLE,
		RULE_GUIDE_SECTIONS,
		type GuideField
	} from '#lib/core/modes/format-guide.ts';
	import { GAME_MODE_FORMAT, GAME_MODE_REVISION, gameModeById } from '#lib/core/modes/index.ts';
	import { officialRuleFiles } from '#lib/core/modes/official-rule-files.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { tick } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ContentsLayout, { type ContentsItem } from '#lib/ui/layout/ContentsLayout.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import FileView from '#lib/ui/primitives/FileView.svelte';
	import GuideDownload from './GuideDownload.svelte';
	import { guideText } from './guide-export.ts';
	import GuideFields from './GuideFields.svelte';
	import { modeLabel } from './labels.ts';

	/**
	 * How to write a mode file, drawn from the format's own guide (core/modes/format-guide.ts),
	 * which a test keeps in step with the format (Trevor, 2026-10-18). App documentation, so
	 * it shows whatever the own-wording setting.
	 */
	interface Props {
		open?: boolean;
		/**
		 * Where it opens: a section (`top`, `part:<name>`) and, in it, the field to
		 * scroll to, by its whole path in a game of elections (`game.election.words.leader`) (Trevor, 2026-11-01: each Mode builder setting links "to the specific part
		 * of the mode creation guide").
		 */
		at?: { section: string; field?: string };
	}

	let { open = $bindable(false), at }: Props = $props();

	const full = JSON.stringify(gameModeById('whale-buffet'), null, 2);

	const items: ContentsItem[] = [
		{ id: 'overview', label: t('modes.guide.overview') },
		{ id: 'top', label: t('modes.guide.top') },
		// One format for game modes and special rules (Trevor, 2026-11-01): every part, in order.
		...[...GUIDE_SECTIONS, ...RULE_GUIDE_SECTIONS].map((p) => ({
			id: `part:${p.part}`,
			label: modeLabel('part', p.part)
		})),
		{ id: 'full', label: t('modes.guide.full') },
		{ id: 'rule-token', label: t('modes.guide.ruleToken') },
		{ id: 'election', label: t('modes.guide.election') }
	];
	// Opens on the overview; on a phone, Back shows the list of sections.
	let current = $state<string | undefined>('overview');
	const part = $derived(
		[...GUIDE_SECTIONS, ...RULE_GUIDE_SECTIONS].find((p) => `part:${p.part}` === current)
	);

	let body = $state<HTMLElement>();
	/** Opened at a setting: that section, scrolled to the field's row, which is outlined. */
	$effect(() => {
		if (!open || !at) return;
		const { section, field } = at;
		current = section;
		if (!field) return;
		void tick().then(() => {
			const at = CSS.escape(field);
			const row = body?.querySelector<HTMLElement>(
				`[data-guide-field="${at}"], [data-part="${at}"]`
			);
			row?.scrollIntoView({ block: 'center' });
		});
	});

	const minimal = JSON.stringify(MINIMAL_EXAMPLE, null, 2);
	const election = JSON.stringify(ELECTION_EXAMPLE, null, 2);
	// A Fabled as a rule file (M103): the Angel, built from the official character data.
	let angel = $state<string>();
	$effect(() => {
		if (current !== 'rule-token' || angel) return;
		void loadOfficialData().then((data) => {
			const file = officialRuleFiles(data).find((f) => f.id === 'angel');
			if (file) angel = JSON.stringify(file, null, 2);
		});
	});
</script>

{#snippet fields(list: GuideField[], parent = '')}
	<GuideFields fields={list} {parent} target={at?.field} />
{/snippet}

<Dialog bind:open title={t('modes.guide.title')} size="full">
	{#snippet headActions()}
		<GuideDownload name="writing-a-mode-file" text={guideText} />
	{/snippet}
	<!-- Sections listed on the left, the chosen one on the right (Trevor, 2026-10-18: "a two
		section modal"); on a phone the list comes first and a section slides in over it. -->
	<ContentsLayout
		label={t('modes.guide.sections')}
		{items}
		{current}
		onSelect={(id) => (current = id)}
		home={current === undefined}
		paneAtHome={false}
		backLabel={t('modes.guide.sections')}
		onBack={() => (current = undefined)}
	>
		<div class="guide" data-testid="mode-guide" bind:this={body}>
			{#if current === 'overview'}
				<h3>{t('modes.guide.overview')}</h3>
				<p data-testid="mode-guide-version">
					{t('modes.guide.version', { format: GAME_MODE_FORMAT, revision: GAME_MODE_REVISION })}
				</p>
				{#each GUIDE_INTRO as line (line)}<p>{line}</p>{/each}
				<FileView
					title={t('modes.guide.example')}
					text={minimal}
					fileName="{MINIMAL_EXAMPLE.id}.json"
					copyLabel={t('modes.copyFile')}
					downloadLabel={t('modes.downloadFile')}
				/>
			{:else if current === 'top'}
				<h3>{t('modes.guide.top')}</h3>
				{@render fields(GUIDE_TOP)}
			{:else if current === 'full'}
				<h3>{t('modes.guide.full')}</h3>
				<FileView
					title={t('modes.guide.full')}
					text={full}
					fileName="whale-buffet.json"
					copyLabel={t('modes.copyFile')}
					downloadLabel={t('modes.downloadFile')}
				/>
			{:else if current === 'rule-token'}
				<h3>{t('modes.guide.ruleToken')}</h3>
				<p>{t('modes.guide.ruleTokenAbout')}</p>
				{#if angel}
					<FileView
						title={t('modes.guide.ruleToken')}
						text={angel}
						fileName="angel.json"
						copyLabel={t('modes.copyFile')}
						downloadLabel={t('modes.downloadFile')}
					/>
				{/if}
			{:else if current === 'election'}
				<h3>{t('modes.guide.election')}</h3>
				{#each ELECTION_GUIDE_INTRO as line (line)}<p>{line}</p>{/each}
				{#each ELECTION_GUIDE as o (o.path)}
					<section class="part" data-part={o.path}>
						<h4><code>{o.path}</code></h4>
						<p>
							{o.about}
							<span class="muted">{o.list ? t('modes.guide.list') : t('modes.guide.object')}</span>
						</p>
						{@render fields(o.fields, o.path)}
					</section>
				{/each}
				<FileView
					title={t('modes.guide.electionExample')}
					text={election}
					fileName="{ELECTION_EXAMPLE.id}.json"
					copyLabel={t('modes.copyFile')}
					downloadLabel={t('modes.downloadFile')}
				/>
			{:else if part}
				<section class="part" data-part={part.part}>
					<h3>{modeLabel('part', part.part)} <code>{part.part}</code></h3>
					<p>
						{part.about}
						<span class="muted">{part.list ? t('modes.guide.list') : t('modes.guide.object')}</span>
					</p>
					<p class="muted">{t('modes.guide.cite')}</p>
					{@render fields(part.fields)}
					{#each part.kinds as k (k.kind)}
						<h4><code>"kind": "{k.kind}"</code></h4>
						<p>{k.about}</p>
						{@render fields(k.fields)}
					{/each}
				</section>
			{/if}
		</div>
	</ContentsLayout>
</Dialog>

<style>
	.guide {
		display: grid;
		align-content: start;
		gap: var(--space-2);
	}
	p,
	h3,
	h4 {
		margin: 0;
	}
	h3 {
		margin-top: var(--space-3);
		font-size: 1.1rem;
	}
	h4 {
		font-size: 1rem;
	}
	.part {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-sm);
	}
	code {
		overflow-wrap: anywhere;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
