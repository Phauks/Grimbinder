<script lang="ts">
	import {
		MAX_REWARD_ITEMS,
		MAX_REWARD_TEXT,
		readRewards,
		STORAGE_GB,
		type Reward
	} from '#lib/core/promo/rewards.ts';
	import { MAX_MARK_WORD } from '#lib/core/profile/plan-mark.ts';
	import { looksLikeRole } from '#lib/core/promo/role-words.ts';
	import { groups } from '#lib/features/groups/groups.svelte.ts';
	import { myScheduled } from '#lib/features/schedule/schedule-api.ts';
	import { whenText } from '#lib/features/schedule/schedule-text.ts';
	import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Combobox from '#lib/ui/primitives/Combobox.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import LengthFields from './LengthFields.svelte';
	import { gbWords, REWARD_ICONS } from './reward-words.ts';

	/** One thing a code or a survey gives, and how: each kind has its own fields. */
	interface Props {
		/** Someone with Pro already always gets it afterwards, so nothing asks. */
		alwaysAfter?: boolean;
	}
	let { alwaysAfter = false }: Props = $props();
	let open = $state(false);
	let reward = $state<Reward>();
	let done: ((reward: Reward) => void) | undefined;
	/** The games this admin posted or hosts; undefined until they arrive. */
	let games = $state.raw<{ id: string; name: string; at: number }[]>();

	export function edit(start: Reward, onDone: (reward: Reward) => void): void {
		reward = $state.snapshot(start) as Reward;
		done = onDone;
		open = true;
		if (start.kind === 'items') void workshopList.load();
		if (start.kind === 'group') void groups.load();
		if (start.kind === 'game')
			myScheduled().then(
				(all) => (games = all.filter((game) => game.role === 'host' && !game.cancelled)),
				() => (games = [])
			);
	}

	function confirm(): void {
		if (!reward) return;
		done?.($state.snapshot(reward) as Reward);
		open = false;
	}
	const sound = $derived(!!reward && !!readRewards([reward]));

	/** What can be picked, with what is picked already, which may be another admin's. */
	const ownGroups = $derived.by(() => {
		const own = (groups.data ?? []).filter(({ owner }) => owner);
		const options = own.map(({ code, name }) => ({ value: code, label: name }));
		if (reward?.kind === 'group' && reward.code && !own.some(({ code }) => code === rewardCode()))
			options.unshift({ value: reward.code, label: reward.name });
		return options;
	});
	const rewardCode = () => (reward?.kind === 'group' ? reward.code : '');
	const ownGames = $derived.by(() => {
		const all = [...(games ?? [])];
		if (reward?.kind === 'game' && reward.id) {
			const { id, name, at } = reward;
			if (!all.some((game) => game.id === id)) all.unshift({ id, name, at });
		}
		return all.map(({ id, name, at }) => ({
			value: id,
			label: name,
			description: whenText(at)
		}));
	});
	const items = $derived.by(() => {
		if (reward?.kind !== 'items') return [];
		const has = new Set(reward.items.map(({ id }) => id));
		return workshopList.items
			.filter(({ id }) => !has.has(id))
			.map(({ id, name, author }) => ({ value: id, label: name, description: author }));
	});

	function addItem(id: string): void {
		const item = workshopList.items.find((each) => each.id === id);
		if (item && reward?.kind === 'items') reward.items.push({ id, name: item.name });
	}
</script>

<Dialog bind:open title={reward ? t(`codes.kind.${reward.kind}`) : ''}>
	{#if reward}
		<div class="fields" data-testid="code-reward">
			{#if reward.kind === 'pro'}
				<LengthFields
					value={reward.length}
					onChange={(length) => reward?.kind === 'pro' && (reward.length = length)}
				/>
				<Select
					label={t('codes.startsWhen')}
					value={reward.starts}
					onChange={(starts) => reward?.kind === 'pro' && (reward.starts = starts)}
					options={(['open', 'used'] as const).map((value) => ({
						value,
						label: t(`codes.starts.${value}`)
					}))}
				/>
				{#if !alwaysAfter}
					<Select
						label={t('codes.had')}
						value={reward.had}
						onChange={(had) => reward?.kind === 'pro' && (reward.had = had)}
						options={(['after', 'refuse'] as const).map((value) => ({
							value,
							label: t(`codes.had.${value}`)
						}))}
					/>
				{/if}
			{:else if reward.kind === 'mark'}
				<TextField label={t('codes.word')} bind:value={reward.word} maxlength={MAX_MARK_WORD} />
				<p class="hint" aria-live="polite">
					{t(looksLikeRole(reward.word) ? 'codes.wordRole' : 'codes.wordHint')}
				</p>
				<LengthFields
					value={reward.length}
					onChange={(length) => reward?.kind === 'mark' && (reward.length = length)}
				/>
			{:else if reward.kind === 'items'}
				<Combobox
					label={t('codes.item')}
					options={items}
					disabled={reward.items.length >= MAX_REWARD_ITEMS}
					onChange={addItem}
					testid="code-item"
				/>
				<ul>
					{#each reward.items as item, i (item.id)}
						<ItemRow icon={REWARD_ICONS.items} name={item.name} line="">
							{#snippet end()}
								<IconButton
									icon="close"
									label={t('codes.remove', { name: item.name })}
									onclick={() => reward?.kind === 'items' && reward.items.splice(i, 1)}
								/>
							{/snippet}
						</ItemRow>
					{/each}
				</ul>
			{:else if reward.kind === 'group'}
				<Select
					label={t('codes.yourGroups')}
					value={reward.code}
					options={ownGroups}
					placeholder={t(ownGroups.length ? 'codes.pickGroup' : 'codes.noGroups')}
					disabled={!ownGroups.length}
					onChange={(code) => {
						if (reward?.kind !== 'group') return;
						reward.name = ownGroups.find(({ value }) => value === code)?.label ?? '';
						reward.code = code;
					}}
				/>
			{:else if reward.kind === 'game'}
				<Select
					label={t('codes.yourGames')}
					value={reward.id}
					options={ownGames}
					placeholder={t(ownGames.length ? 'codes.pickGame' : 'codes.noGames')}
					disabled={!ownGames.length}
					onChange={(id) => {
						const game = games?.find((each) => each.id === id);
						if (reward?.kind === 'game' && game) Object.assign(reward, game);
					}}
				/>
			{:else if reward.kind === 'storage'}
				<Select
					label={t('codes.size')}
					value={String(reward.gb)}
					options={STORAGE_GB.map((gb) => ({ value: String(gb), label: gbWords(gb) }))}
					onChange={(value) => {
						const gb = STORAGE_GB.find((each) => String(each) === value);
						if (reward?.kind === 'storage' && gb) reward.gb = gb;
					}}
				/>
				<LengthFields
					value={reward.length}
					onChange={(length) => reward?.kind === 'storage' && (reward.length = length)}
				/>
			{:else}
				<TextField label={t('codes.what')} bind:value={reward.text} maxlength={MAX_REWARD_TEXT} />
				<TextField
					label={t('codes.how')}
					bind:value={reward.how}
					placeholder={t('codes.got.collect')}
					maxlength={MAX_REWARD_TEXT}
				/>
			{/if}
		</div>
	{/if}
	{#snippet actions()}
		<ModalActions onCancel={() => (open = false)} onConfirm={confirm} disabled={!sound} />
	{/snippet}
</Dialog>

<style>
	.fields {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}
	.hint {
		margin: 0;
		color: var(--on-surface-muted);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
