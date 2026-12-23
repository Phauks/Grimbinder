<script lang="ts">
	import { resolve } from '$app/paths';
	import type { SharedKind } from '#lib/core/modes/shared-kinds.ts';
	import { FILE_GUIDES } from '#lib/core/workshop/file-guide/index.ts';
	import GuideDownload from '#lib/features/modes/GuideDownload.svelte';
	import GuideFields from '#lib/features/modes/GuideFields.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Crumbs from '#lib/ui/layout/Crumbs.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import FileView from '#lib/ui/primitives/FileView.svelte';
	import { fieldCount, objectGroups } from './groups.ts';
	import { guideLimits, kindGuideText } from './kind-guide-text.ts';

	/**
	 * How to write one kind of file: what it is and its limits, every part field by field, and a
	 * whole file to start from, beside the parts where there is room and after them on a phone.
	 */
	interface Props {
		kind: SharedKind;
	}
	let { kind }: Props = $props();

	const guide = $derived(FILE_GUIDES[kind]);
	const title = $derived(t(`workshop.kinds.${kind}`));
	const groups = $derived(objectGroups(guide));
	/** Many parts start closed, so the page opens as a list of them. */
	const long = $derived(groups.length > 6);
</script>

{#snippet objects()}
	{#each groups as group, i (group.path)}
		<PageSection
			title={group.path || t('workshop.guide.file')}
			collapsible={long}
			defaultOpen={i === 0}
			card={!long}
			count={group.objects.reduce((sum, o) => sum + fieldCount(o), 0)}
		>
			{#each group.objects as o (o.path)}
				<div class="object">
					{#if o.path !== group.path}<h3><code>{o.path}</code></h3>{/if}
					{#if o.about}<p class="muted">
							{o.about}
							{#if o.holds !== 'object'}{t(`modes.guide.${o.holds}`)}{/if}
						</p>{/if}
					<GuideFields fields={o.fields} kinds={o.kinds} />
				</div>
			{/each}
		</PageSection>
	{/each}
{/snippet}

<svelte:head><title>{title}</title></svelte:head>

<Page {title}>
	{#snippet subtitle()}
		<Crumbs crumbs={[{ label: t('workshop.guide.title'), href: resolve('/workshop/guide') }]} />
	{/snippet}
	{#snippet actions()}
		<GuideDownload name="{kind}-file-guide" text={(format) => kindGuideText(kind, format)} />
	{/snippet}
	<div class="wrap">
		<div class="guide" data-testid="kind-guide">
			<div class="intro">
				<p>{guide.about}</p>
				<dl class="facts">
					{#each guideLimits(kind) as limit (limit.name)}
						<div>
							<dt>{limit.name}</dt>
							<dd>{limit.value}</dd>
						</div>
					{/each}
				</dl>
			</div>
			<div class="parts">
				{#if guide.notes.length}
					<ul class="notes">
						{#each guide.notes as note (note)}<li>{note}</li>{/each}
					</ul>
				{/if}
				{#if long}{@render objects()}{:else}<Panel>{@render objects()}</Panel>{/if}
			</div>
			<div class="example">
				<FileView
					title={t('workshop.guide.example')}
					text={JSON.stringify(guide.example, null, 2)}
					fileName="{kind}-example.json"
					copyLabel={t('workshop.guide.copyExample')}
					downloadLabel={t('workshop.guide.downloadExample')}
				/>
			</div>
		</div>
	</div>
</Page>

<style>
	.wrap {
		container-type: inline-size;
	}
	.guide {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	p {
		margin: 0;
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
	.intro,
	.parts,
	.object {
		display: grid;
		gap: var(--space-3);
		align-content: start;
		grid-template-columns: minmax(0, 1fr);
	}
	.object + .object {
		padding-top: var(--space-3);
		border-top: 1px solid var(--border);
	}
	.notes {
		margin: 0;
		padding-inline-start: 1.2em;
		display: grid;
		gap: var(--space-2);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		margin: 0;
	}
	.facts dt {
		color: var(--on-surface-muted);
		font-size: 0.85em;
	}
	.facts dd {
		margin: 0;
	}
	.muted {
		color: var(--on-surface-muted);
	}
	@container (min-width: 52rem) {
		.guide {
			grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
			grid-template-areas: 'intro example' 'parts example';
			grid-template-rows: auto 1fr;
			column-gap: var(--space-5);
		}
		.intro {
			grid-area: intro;
		}
		.parts {
			grid-area: parts;
		}
		.example {
			grid-area: example;
			position: sticky;
			top: var(--space-4);
			align-self: start;
			max-height: calc(100dvh - 2 * var(--space-4));
			overflow-y: auto;
		}
	}
</style>
