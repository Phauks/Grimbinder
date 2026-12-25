<script lang="ts">
	import { onMount } from 'svelte';
	import { readConnectorFile } from '#lib/core/connectors/connector-file.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import { fetchItemFile } from '../workshop-api.ts';

	/**
	 * What a connector reaches, before anyone adds it (security review, 2026-12-18): the one site
	 * our server asks, whether your searches are sent to it, and that its scripts are checked like
	 * any other.
	 */
	interface Props {
		id: string;
		hidden: boolean;
	}
	let { id, hidden }: Props = $props();

	let host = $state<string | undefined>();
	/** It searches its site, so the words and filters go there. */
	let searches = $state(false);

	onMount(() => {
		if (hidden) return;
		void fetchItemFile(id)
			.then(({ file }) => {
				const read = readConnectorFile(file);
				if (!read.ok) return;
				host = new URL(read.file.url).hostname;
				searches = read.file.search !== undefined;
			})
			.catch(() => (host = undefined));
	});

	const rows: { icon: IconSlot; name: () => string; why: string }[] = $derived([
		{ icon: 'connector', name: () => host ?? t('common.none'), why: t('workshop.reaches.site') },
		{
			icon: 'hide',
			name: () => t(searches ? 'workshop.reaches.sendsSearch' : 'workshop.reaches.sendsNothing'),
			why: t(searches ? 'workshop.reaches.sendsSearchWhy' : 'workshop.reaches.sendsNothingWhy')
		},
		{
			icon: 'download',
			name: () => t('workshop.reaches.scripts'),
			why: t('workshop.reaches.scriptsWhy')
		}
	]);
</script>

<PageSection title={t('workshop.reaches')}>
	<ul class="rows" data-testid="connector-reaches">
		{#each rows as row (row.icon)}
			<li class="row">
				<span class="icon"><Icon name={row.icon} /></span>
				<span class="what">
					<span class="name">{row.name()}</span>
					<span class="muted">{row.why}</span>
				</span>
			</li>
		{/each}
	</ul>
</PageSection>

<style>
	.rows {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
		display: grid;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.icon {
		font-size: 1.4em;
		color: var(--heading);
	}
	.what {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
		overflow-wrap: anywhere;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
