<script lang="ts">
	import type { SpecialRule } from '#lib/core/modes/index.ts';
	import { readSpecialRuleFile } from '#lib/core/modes/kept-files.ts';
	import ModeValue from '#lib/features/modes/ModeValue.svelte';
	import ModeParts from '#lib/features/modes/ModeParts.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { fetchItemFile } from '../workshop-api.ts';
	import type { KindSectionProps } from './kind-view.ts';

	/**
	 * What a special rule does, on its Workshop page: the choices it brings to New game, then the
	 * cards Inspect shows, each saying whether the app runs it or the Storyteller does. Read from
	 * its newest file, uncounted.
	 */
	let { id }: KindSectionProps = $props();

	let rule = $state.raw<SpecialRule | undefined>();
	let failed = $state(false);
	$effect(() => {
		const itemId = id;
		rule = undefined;
		failed = false;
		void (async () => {
			try {
				const read = readSpecialRuleFile((await fetchItemFile(itemId)).file);
				if (itemId !== id) return;
				if (read.ok) rule = read.rule;
				else failed = true;
			} catch {
				// Download says what went wrong.
				if (itemId === id) failed = true;
			}
		})();
	});
	/** What a section says until the file is read: never that the rule has none of something. */
	const unread = $derived(failed ? t('none.preview') : t('workshop.loading'));
	const switches = $derived(rule?.switches ?? []);
	/** Who made the rule up and where it comes from, as its file says: not always its publisher. */
	const credits = $derived(
		[
			{ label: t('modes.authors'), links: rule?.authors ?? [] },
			{ label: t('modes.sources'), links: rule?.sources ?? [] }
		].filter((row) => row.links.length > 0)
	);
</script>

<div class="sections">
	<PageSection title={t('workshop.rule.choices')}>
		{#if switches.length}
			<ul class="choices" data-testid="workshop-rule-choices">
				{#each switches as sw (sw.id)}
					<li>
						<span>{sw.name}</span>
						<span class="starts">{sw.default ? t('workshop.rule.on') : t('workshop.rule.off')}</span
						>
					</li>
				{/each}
			</ul>
		{:else}
			<NoneState icon="settings" text={rule ? t('none.choices') : unread} />
		{/if}
	</PageSection>
	<PageSection title={t('workshop.rule.changes')}>
		{#if rule}
			<ModeParts mode={rule} />
		{:else}
			<NoneState icon="changes" text={unread} />
		{/if}
	</PageSection>
	<PageSection title={t('workshop.rule.credits')}>
		{#if credits.length}
			<dl data-testid="workshop-rule-credits">
				{#each credits as { label, links } (label)}
					<div class="credit">
						<dt>{label}</dt>
						{#each links as link (link.title + link.url)}
							<dd><ModeValue field="source" value={link} /></dd>
						{/each}
					</div>
				{/each}
			</dl>
		{:else}
			<NoneState icon="credits" text={rule ? t('none.credits') : unread} />
		{/if}
	</PageSection>
</div>

<style>
	.sections {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		margin-block: var(--space-2);
	}
	.choices {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		padding-block: var(--space-2);
	}
	li + li {
		border-top: 1px solid var(--border);
	}
	dl {
		display: grid;
		gap: var(--space-3);
		margin: 0;
	}
	.credit {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-1);
	}
	dd {
		margin: 0;
	}
	dt,
	.starts {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.starts {
		flex: none;
	}
</style>
