<script lang="ts">
	import type { LogEntry } from '#lib/core/engine/index.ts';
	import HistoryLine from './HistoryLine.svelte';
	import { changeParts } from './history.ts';
	import { gameAt } from '#lib/features/history/recap.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import type { SharedLink } from '#lib/features/room/storytellers/shared-link.svelte.ts';

	/**
	 * Two Storytellers changed the same thing at once (plan M237): the first change stands, and
	 * the one who came second decides whether theirs is done after all. Both are said as History
	 * says them. Closed without an answer, the first one stands.
	 */
	let { open = $bindable(false), link }: { open?: boolean; link: SharedLink | undefined } =
		$props();

	const clash = $derived(link?.clashes[0]);
	const game = $derived(clash && link?.game);
	/** The game just before the first of the two changes. */
	const before = $derived.by(() => {
		if (!game) return undefined;
		const { entries, cursor } = game.session.log;
		const at = entries.findIndex(
			(entry) => entry.at === clash?.first?.at && entry.by === clash.first.by
		);
		return gameAt(entries, at < 0 ? cursor : at);
	});
	const parts = (entry: LogEntry) => changeParts(entry, before, game!.characters);
</script>

<Dialog bind:open title={t('co-storytellers.clashTitle')}>
	{#if clash?.first && game}
		<dl data-testid="storytellers-clash">
			<dt>{t('co-storytellers.clashTheirs', { name: clash.first.by ?? t('day.storyteller') })}</dt>
			<dd><HistoryLine parts={parts(clash.first)} characters={game.characters} /></dd>
			<dt>{t('co-storytellers.clashMine')}</dt>
			<dd><HistoryLine parts={parts(clash.mine)} characters={game.characters} /></dd>
		</dl>
		<div class="answers">
			<Button variant="quiet" onclick={() => link?.decide(false)}
				>{t('co-storytellers.keepTheirs')}</Button
			>
			<Button variant="accent" onclick={() => link?.decide(true)}
				>{t('co-storytellers.useMine')}</Button
			>
		</div>
	{/if}
</Dialog>

<style>
	dl {
		display: grid;
		gap: var(--space-1);
		margin: 0;
	}
	dt {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	dd {
		margin: 0 0 var(--space-2);
		line-height: 1.9;
	}
	.answers {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
