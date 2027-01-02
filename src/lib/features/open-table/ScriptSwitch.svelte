<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ActionRow from '#lib/ui/primitives/ActionRow.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { tableScripts } from './table-scripts.svelte.ts';

	/**
	 * An imported table's scripts, on the device that runs the room: whether they run, and which
	 * of their commands do nothing here. Not there at all for a table that came with none.
	 */
	let { disabled }: { disabled: boolean } = $props();
	let reading = $state(false);
	const count = $derived(tableScripts.missing.length + tableScripts.problems.length);
	const note = $derived(
		tableScripts.state === 'failed' ? t('open-table.scripts.failed') : t('open-table.scripts.note')
	);
</script>

{#if tableScripts.kept}
	<div class="run">
		<Toggle
			label={t('open-table.scripts.run')}
			description={note}
			checked={tableScripts.state === 'on' || tableScripts.state === 'starting'}
			{disabled}
			onChange={(on) => (on ? tableScripts.start() : tableScripts.stop())}
		/>
	</div>
	<ActionRow
		icon="script"
		label={t('open-table.scripts.read')}
		href="{resolve('/import-table/scripts')}#table={encodeURIComponent(tableScripts.kept.table)}"
	/>
	<ActionRow
		icon="warning"
		label={t('open-table.scripts.missing', { count })}
		disabled={!count}
		onclick={() => (reading = true)}
	/>
	<Dialog bind:open={reading} title={t('open-table.scripts.missingTitle')}>
		<div class="lists">
			<section>
				<h3>{t('open-table.scripts.commands')}</h3>
				<p>{t('open-table.scripts.commandsLine')}</p>
				{#if tableScripts.missing.length}<p class="names">{tableScripts.missing.join(', ')}</p>
				{:else}<NoneState inline />{/if}
			</section>
			<section>
				<h3>{t('open-table.scripts.problems')}</h3>
				{#if tableScripts.problems.length}
					<ul>
						{#each tableScripts.problems as { script, problem } (`${script}:${problem}`)}
							<li><strong>{script}</strong> {problem}</li>
						{/each}
					</ul>
				{:else}<NoneState inline />{/if}
			</section>
		</div>
	</Dialog>
{/if}

<style>
	/* A row of the Session's list, as the ActionRows round it. */
	.run {
		padding: var(--space-2) var(--space-1);
		border-bottom: 1px solid var(--border);
	}
	.lists {
		display: grid;
		gap: var(--space-4);
		overflow-wrap: anywhere;
	}
	h3,
	p,
	ul {
		margin: 0;
	}
	ul {
		padding-inline-start: var(--space-4);
	}
</style>
