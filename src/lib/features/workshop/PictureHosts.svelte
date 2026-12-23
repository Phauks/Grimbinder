<script lang="ts">
	import { onMount } from 'svelte';
	import { pictureHosts } from '#lib/core/workshop/picture-hosts.ts';
	import type { WorkshopKind } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { fetchItemFile } from './workshop-api.ts';

	/**
	 * Where a script's, character's or collection's pictures load from, before anyone downloads
	 * it (security review W2, Trevor 2026-12-18: art packs hold their pictures, these keep links).
	 */
	interface Props {
		id: string;
		kind: WorkshopKind;
		hidden: boolean;
	}
	let { id, kind, hidden }: Props = $props();

	const LINKED_PICTURE_KINDS: readonly WorkshopKind[] = ['script', 'character', 'collection'];
	const shown = $derived(LINKED_PICTURE_KINDS.includes(kind));
	let hosts = $state<string[] | undefined>();

	onMount(() => {
		if (!shown || hidden) return;
		void fetchItemFile(id)
			.then(({ file }) => (hosts = pictureHosts(file)))
			.catch(() => (hosts = []));
	});
</script>

{#if shown}
	<PageSection title={t('workshop.pictureHosts')} count={hosts?.length}>
		{#if hosts && hosts.length > 0}
			<ul class="rows" data-testid="workshop-picture-hosts">
				{#each hosts as host (host)}
					<li class="row">
						<span class="icon"><Icon name="appearance" /></span>
						<span class="name">{host}</span>
					</li>
				{/each}
			</ul>
		{:else}
			<NoneState icon="photo" text={t('none.hosts')} />
		{/if}
	</PageSection>
{/if}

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
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
		overflow-wrap: anywhere;
	}
</style>
