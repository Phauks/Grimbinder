<script lang="ts">
	import { MAX_CREDITS, sameCredit, type Credit } from '#lib/core/data/credits.ts';
	import { accountOf, type CreditedAccount } from '#lib/core/workshop/credited-accounts.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { untrack } from 'svelte';
	import AddCreditDialog from './AddCreditDialog.svelte';
	import { peopleOn, ROW_GROUPS, type CreditRow } from './credit-rows.ts';
	import { creditText } from './credit-text.ts';

	/**
	 * Who made an item and each of its parts, a row for each (Trevor, 2026-12-26, picked A, then
	 * "Credit every part, as drawn"): several people on a part, each with what they did. Mount it
	 * only while open.
	 */
	interface Props {
		open: boolean;
		rows: readonly CreditRow[];
		/** Whose account each name is (Trevor, 2026-12-26, "They accept first, as drawn"). */
		accounts: readonly CreditedAccount[];
		onConfirm: (rows: CreditRow[], accounts: CreditedAccount[]) => void;
	}
	let { open = $bindable(), rows, accounts, onConfirm }: Props = $props();

	// The window edits a copy until Confirm.
	let now = $state.raw<CreditRow[]>(untrack(() => [...rows]));

	let accountsNow = $state.raw<readonly CreditedAccount[]>(untrack(() => accounts));
	let adding = $state.raw<CreditRow>();
	let addOpen = $state(false);
	const people = $derived(peopleOn(now));

	function change(row: CreditRow, people: Credit[]) {
		now = now.map((other) => (other.place === row.place ? { ...other, people } : other));
	}

	function add(row: CreditRow, added: Credit[], user: string) {
		const [{ name }] = added;
		const before = accountOf(accountsNow, name);
		if ((before?.user ?? '') !== user) {
			const others = accountsNow.filter((other) => other !== before);
			// The one it had before the window opened may have accepted.
			const known = accounts.find((other) => other.name === name && other.user === user);
			accountsNow = user ? [...others, known ?? { name, user, accepted: false }] : others;
		}
		const there = now.find(({ place }) => place === row.place)?.people ?? [];
		const fresh = added.filter((credit) => !there.some((other) => sameCredit(other, credit)));
		change(row, [...there, ...fresh].slice(0, MAX_CREDITS));
	}
</script>

<Dialog bind:open title={t('credits.title')} size="wide">
	{#each ROW_GROUPS as group (group)}
		{@const inGroup = now.filter((row) => row.group === group)}
		{#if inGroup.length}
			<h3>{t(`credits.group.${group}`)}</h3>
			<ul data-testid="credits-{group}">
				{#each inGroup as row (row.place)}
					{@const drawn = row.picture !== undefined}
					<li class:drawn>
						{#if drawn}
							<span class="thumb" class:icon={group === 'characters'}
								><img src={row.picture} alt="" loading="lazy" draggable="false" /></span
							>
						{/if}
						<span class="name">{row.name}</span>
						<span class="people">
							{#each row.people as credit (`${credit.name}|${credit.work}|${credit.detail}`)}
								{@const work = creditText(credit, row.place)}
								{@const account = accountOf(accountsNow, credit.name)}
								<span class="credit" data-testid="credit">
									<span class="who">
										<span
											>{#if account}<Icon name="profile" />
											{/if}{credit.name}</span
										>
										<span class="work"
											>{account && !account.accepted
												? `${work} · ${t('credits.asked')}`
												: work}</span
										>
									</span>
									<IconButton
										icon="close"
										label={t('credits.remove', { name: credit.name, work })}
										onclick={() =>
											change(
												row,
												row.people.filter((other) => other !== credit)
											)}
									/>
								</span>
							{/each}
							<IconButton
								icon="add"
								label={row.people.length < MAX_CREDITS
									? t('credits.add', { name: row.name })
									: t('credits.full')}
								disabled={row.people.length >= MAX_CREDITS}
								onclick={() => {
									adding = row;
									addOpen = true;
								}}
							/>
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	{/each}
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => {
				onConfirm(
					now,
					accountsNow.filter((account) => people.some(({ name }) => accountOf([account], name)))
				);
				open = false;
			}}
		/>
	{/snippet}
</Dialog>

{#if adding && addOpen}
	{@const row = adding}
	<AddCreditDialog
		bind:open={addOpen}
		place={row.place}
		part={row.name}
		{people}
		accounts={accountsNow}
		onAdd={(credits, user) => add(row, credits, user)}
	/>
{/if}

<style>
	h3 {
		margin: var(--space-4) 0 0;
		color: var(--on-surface-muted);
		font-size: 1.05em;
	}
	h3:first-child {
		margin-top: 0;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2.4fr);
		align-items: center;
		gap: var(--space-1) var(--space-3);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.drawn {
		grid-template-columns: 4rem minmax(0, 1fr) minmax(0, 3fr);
	}
	.thumb {
		display: grid;
		place-items: center;
		aspect-ratio: 4 / 3;
		border-radius: var(--radius-md);
		background: var(--artwork-ground);
		overflow: hidden;
	}
	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.thumb.icon img {
		width: 72%;
		height: 84%;
	}
	.name {
		color: var(--heading);
		overflow-wrap: anywhere;
	}
	.people {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
	.credit {
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		min-height: var(--tap-target);
		padding-inline-start: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-full);
	}
	.who {
		display: grid;
		min-width: 0;
		line-height: calc(1.2 * var(--line-spacing));
		overflow-wrap: anywhere;
	}
	.work {
		color: var(--on-surface-muted);
		font-size: 0.8em;
	}
	@media (max-width: 40rem) {
		li {
			grid-template-columns: minmax(0, 1fr);
		}
		.drawn {
			grid-template-columns: 4rem minmax(0, 1fr);
		}
		.drawn .thumb {
			grid-row: span 2;
		}
	}
</style>
