<script lang="ts">
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';
	import ReceivedQuestion from './ReceivedQuestion.svelte';
	import type { ReceivedRuling } from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { agoText } from './rulings-text.ts';
	import { rulings } from './rulings.svelte.ts';

	/**
	 * The questions you were asked: the list beside the open one where there is room, one at a
	 * time on a phone, as Messages is.
	 */

	/** The width, in rem, from which the list and a question fit side by side: a small laptop with the sidebar open too. */
	const WIDE_REM = 38;
	const font = watchRootFont();
	let width = $state(0);
	const wide = $derived(width >= WIDE_REM * font.current);

	type Tab = 'waiting' | 'answered';
	let tab = $state<Tab>('waiting');
	let shown = $state<string>();
	const list = $derived(tab === 'waiting' ? rulings.waiting : rulings.answered);
	const picked = $derived(rulings.data?.received.find(({ id }) => id === shown));
	const current = $derived(picked ?? (wide ? list[0] : undefined));
</script>

{#snippet rows(items: readonly ReceivedRuling[])}
	{#if items.length}
		<ul>
			{#each items as ruling (ruling.id)}
				<li>
					<button
						type="button"
						aria-current={current?.id === ruling.id}
						onclick={() => (shown = ruling.id)}
					>
						<span class="face"><PersonAvatar person={ruling.by} /></span>
						<span class="what">
							<span class="words">{ruling.text}</span>
							<small>{[ruling.game, agoText(ruling.at)].filter(Boolean).join(' · ')}</small>
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{:else}<NoneState testid="rulings-none" icon="faq" text={t('none.questions')} fill />{/if}
{/snippet}

<!-- Measured outside, so the answer doesn't depend on the layout it picks. -->
<div class="room" bind:clientWidth={width}>
	<div class="inbox" class:wide data-testid="rulings-inbox">
		{#if wide || !current}
			<div class="list">
				<Tabs
					bind:value={
						() => tab,
						(next) => {
							tab = next;
							shown = undefined;
						}
					}
					label={t('rulings.inbox')}
					tabs={[
						{
							value: 'waiting',
							label: t('rulings.waiting'),
							count: rulings.waiting.length,
							warn: true
						},
						{ value: 'answered', label: t('rulings.answered') }
					]}
				>
					{#snippet panel(which)}{@render rows(
							which === 'waiting' ? rulings.waiting : rulings.answered
						)}{/snippet}
				</Tabs>
			</div>
		{/if}
		{#if current}
			<div class="open">
				{#key current.id}
					<ReceivedQuestion
						ruling={current}
						onBack={wide ? undefined : () => (shown = undefined)}
						onAnswered={() => (shown = undefined)}
					/>
				{/key}
			</div>
		{/if}
	</div>
</div>

<style>
	.inbox {
		min-width: 0;
	}
	.wide {
		display: grid;
		grid-template-columns: minmax(16rem, 21rem) minmax(0, 1fr);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface);
		overflow: hidden;
	}
	.wide .list {
		padding: var(--space-3);
		border-inline-end: var(--border-width) solid var(--border);
	}
	.wide .open {
		padding: var(--space-4);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	button {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2);
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding: var(--space-3) var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background: none;
		color: var(--on-surface);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	button[aria-current='true'] {
		background: var(--surface-selected);
	}
	.face {
		display: grid;
		inline-size: 2.25rem;
		block-size: 2.25rem;
	}
	.what {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}
	.words {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		line-height: calc(1.35 * var(--line-spacing));
		overflow-wrap: anywhere;
	}
	small {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
</style>
