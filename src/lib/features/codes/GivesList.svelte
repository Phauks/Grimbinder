<script lang="ts">
	import { canRepeat, MAX_REWARDS, type Reward, type RewardKind } from '#lib/core/promo/rewards.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { blankReward } from './code-draft.ts';
	import { REWARD_ICONS, rewardDetail } from './reward-words.ts';
	import RewardDialog from './RewardDialog.svelte';

	/** What a code or a survey gives, a row each, for the admin putting it together. */
	interface Props {
		gives: Reward[];
		/** The kinds that can be added. */
		kinds: readonly RewardKind[];
		/** Money off Pro is on the menu too, for once payments open. */
		money?: boolean;
		/** Someone with Pro already always gets it afterwards, so nothing asks. */
		alwaysAfter?: boolean;
		testid?: string;
	}
	let { gives = $bindable(), kinds, money = false, alwaysAfter = false, testid }: Props = $props();
	let dialog = $state<ReturnType<typeof RewardDialog>>();

	const nameOf = (kind: RewardKind) => t(`codes.kind.${kind}`);
	const full = $derived(gives.length >= MAX_REWARDS);
	const items = $derived([
		...kinds.map((kind) => ({
			value: kind,
			label: nameOf(kind),
			icon: REWARD_ICONS[kind],
			disabled: full || (!canRepeat(kind) && gives.some((reward) => reward.kind === kind)),
			onSelect: () => dialog?.edit(blankReward(kind), (reward) => gives.push(reward))
		})),
		...(money
			? [
					{
						value: 'money',
						label: t('codes.kind.money'),
						icon: REWARD_ICONS.pro,
						disabled: true,
						divider: true,
						onSelect: () => {}
					}
				]
			: [])
	]);
</script>

<ul data-testid={testid}>
	{#each gives as reward, i (i)}
		<ItemRow
			icon={REWARD_ICONS[reward.kind]}
			name={nameOf(reward.kind)}
			line={rewardDetail(reward)}
			onclick={() => dialog?.edit(gives[i], (next) => (gives[i] = next))}
		>
			{#snippet end()}
				<IconButton
					icon="close"
					label={t('codes.remove', { name: nameOf(reward.kind) })}
					onclick={() => gives.splice(i, 1)}
				/>
			{/snippet}
		</ItemRow>
	{/each}
</ul>
<Menu label={t('codes.add')} {items}>
	{#snippet trigger()}<span class="add"><Icon name="add" /> {t('codes.add')}</span>{/snippet}
</Menu>

<RewardDialog bind:this={dialog} {alwaysAfter} />

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.add {
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
		padding: 0 var(--space-3);
		color: var(--heading);
		white-space: nowrap;
	}
</style>
