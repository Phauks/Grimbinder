<script lang="ts">
	import { resolve } from '$app/paths';
	import type { MarkAsked } from '#lib/core/profile/plan-mark.ts';
	import type { RewardResult, ShownReward } from '#lib/core/promo/rewards.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { REWARD_ICONS, resultWords, rewardLines } from './reward-words.ts';

	/**
	 * What a code gives, before and after it is used: on the Use a Code page, and as New Code
	 * shows how that will look. Also Pro someone bought, on Your Gift.
	 */
	interface Props {
		heading: string;
		message: string;
		rewards?: readonly ShownReward[];
		/** What it gives where that isn't a code's. */
		lines?: readonly { icon: IconSlot; text: string }[];
		/** Once it is used: what became of each reward, null for one they didn't pick. */
		results?: readonly (RewardResult | null)[];
		/** They get one of them: its number, and what picking another does. */
		choose?: boolean;
		choice?: number;
		onChoose?: (choice: number) => void;
		disabled?: boolean;
		/** The mark by their name that shows now, and what showing one a code gave them does. */
		shownMark?: MarkAsked;
		onShowMark?: (word: string) => void;
	}
	let {
		heading,
		message,
		rewards = [],
		lines = [],
		results,
		choose = false,
		choice,
		onChoose,
		disabled = false,
		shownMark,
		onShowMark
	}: Props = $props();

	const lasts = (result: RewardResult) =>
		result.state === 'done' && (!result.until || result.until > Date.now());
	const GOT = ['done', 'waits'];
	const picks = $derived(choose && !results);
	const rows = $derived(
		rewards
			.map((reward, index) => ({ reward, index, result: results?.[index] }))
			.filter(({ result }) => result !== null)
	);
</script>

{#snippet line(reward: ShownReward, result?: RewardResult)}
	<span class="icon"
		><Icon
			name={result && GOT.includes(result.state) ? 'check' : REWARD_ICONS[reward.kind]}
		/></span
	>
	<span class="text">
		{#if reward.kind === 'items' && result?.state === 'done'}
			{#each reward.items as item (item.id)}
				<a href={resolve('/workshop/[id]', { id: item.id })}>{item.name}</a>
			{/each}
		{:else}
			{#each rewardLines(reward) as words, i (i)}<span>{words}</span>{/each}
		{/if}
		{#if result}
			<span class="muted">
				{#if result.state === 'rules'}
					<a href={resolve(`/groups#group=${result.code}`)}>{resultWords(reward, result)}</a>
				{:else}{resultWords(reward, result)}{/if}
			</span>
			{#if reward.kind === 'mark' && onShowMark && lasts(result)}
				<Button disabled={shownMark === reward.word} onclick={() => onShowMark(reward.word)}
					>{t(shownMark === reward.word ? 'codes.markShown' : 'codes.showMark')}</Button
				>
			{/if}
		{/if}
	</span>
{/snippet}

<section class="gift" data-testid="gift">
	<h2>{heading}</h2>
	{#if message}<p>{message}</p>{/if}
	{#if picks}<p class="pick">{t('codes.chooseOne')}</p>{/if}
	<ul role={picks ? 'radiogroup' : undefined} aria-label={picks ? t('codes.chooseOne') : undefined}>
		{#each rows as { reward, result, index } (index)}
			<li role={picks ? 'presentation' : undefined}>
				{#if picks}
					<label class="row" class:on={choice === index}>
						<input
							type="radio"
							class="visually-hidden"
							name="gift"
							checked={choice === index}
							{disabled}
							onchange={() => onChoose?.(index)}
						/>
						{@render line(reward)}
					</label>
				{:else}
					<div class="row">{@render line(reward, result ?? undefined)}</div>
				{/if}
			</li>
		{/each}
		{#each lines as { icon, text } (text)}
			<li>
				<div class="row"><span class="icon"><Icon name={icon} /></span><span>{text}</span></div>
			</li>
		{/each}
	</ul>
</section>

<style>
	.gift {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4);
		border: var(--card-border);
		border-radius: var(--card-radius);
		background: var(--card-background);
		text-align: center;
		overflow-wrap: anywhere;
	}
	h2,
	p {
		margin: 0;
	}
	h2 {
		color: var(--heading);
		font-size: 1.6rem;
	}
	p {
		color: var(--on-surface-muted);
	}
	.pick {
		margin-top: var(--space-2);
		color: var(--heading);
	}
	ul {
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
		text-align: start;
	}
	li {
		border-top: 1px solid var(--border);
	}
	.row {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-3);
		align-items: center;
		min-height: 3.25rem;
		padding: var(--space-2);
	}
	label.row {
		cursor: pointer;
	}
	.on {
		background: var(--surface-selected);
	}
	.row:has(:focus-visible) {
		outline: var(--focus-ring);
	}
	.icon {
		color: var(--heading);
		font-size: 1.5rem;
		line-height: 1;
	}
	.text {
		display: grid;
		gap: var(--space-1);
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
