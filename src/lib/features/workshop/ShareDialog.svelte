<script lang="ts">
	import type { WorkshopPage } from '#lib/core/workshop/workshop.ts';
	import type { PeopleChange, WorkshopPerson } from '#lib/core/workshop/workshop-people.ts';
	import type { ShareChange, ShareRole } from '#lib/core/workshop/workshop-share.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { accessOptions, roleOptions } from './access-text.ts';
	import AuthorLink from './AuthorLink.svelte';
	import BetaCodeCard from './BetaCodeCard.svelte';
	import { itemLink } from './beta-link.ts';
	import { changePeople, shareItem } from './workshop-api.ts';

	/**
	 * The Share window of an item, for its owner and their team (Trevor, 2026-12-22, mockups-13,
	 * option A): who can see it, its link and QR code, the people added with what each may do,
	 * and its beta code.
	 */
	interface Props {
		open: boolean;
		page: WorkshopPage;
		onChanged: (page: WorkshopPage) => void;
		/** Opens the link's QR code. */
		onQrCode: () => void;
	}
	let { open = $bindable(), page, onChanged, onQrCode }: Props = $props();

	const item = $derived(page.item);
	let username = $state('');
	let role = $state<ShareRole>('viewer');
	let busy = $state(false);
	/** Who the item is about to be handed over to, once confirmed. */
	let next = $state('');
	let handingOver = $state(false);

	/** Runs one change and shows what came of it; false when it didn't work. */
	async function change(run: () => Promise<WorkshopPage>): Promise<boolean> {
		if (busy) return false;
		busy = true;
		try {
			onChanged(await run());
			return true;
		} catch (e) {
			toast(t('workshop.people.failed'), errorMessage(e));
			return false;
		} finally {
			busy = false;
		}
	}

	const share = (to: ShareChange) =>
		change(async () => {
			const { access, betaCode } = await shareItem(item.id, to);
			return { ...page, item: { ...item, access }, betaCode };
		});

	const people = (to: PeopleChange) =>
		change(async () => ({ ...page, people: await changePeople(item.id, to) }));

	async function add() {
		const name = username.trim();
		if (name && (await people({ action: 'invite', name, role }))) username = '';
	}

	async function handOver() {
		const done = await change(async () => ({
			...page,
			people: await changePeople(item.id, { action: 'hand-over', name: next }),
			item: { ...item, author: next },
			role: 'collaborator'
		}));
		if (done) toast(t('workshop.people.handedOver', { item: item.name, name: next }));
	}

	/** The owner may hand the item over to someone who works on it already. */
	const handsOverTo = (person: WorkshopPerson) =>
		page.role === 'owner' && person.accepted && person.role === 'collaborator';
</script>

<Dialog bind:open title={t('workshop.shareTitle', { name: item.name })}>
	<div class="share" data-testid="workshop-share">
		<Select
			label={t('workshop.access')}
			value={item.access}
			options={accessOptions()}
			disabled={busy}
			onChange={(access) => void share({ access })}
		/>
		<div class="two">
			<Button
				icon="copy"
				onclick={() =>
					void copyText(itemLink(item.id), {
						copied: [t('workshop.share.copied')],
						failed: [t('share.copyFailed')]
					})}>{t('workshop.share.copy')}</Button
			>
			<Button onclick={onQrCode}>{t('workshop.share.qr')}</Button>
		</div>
		<h3>{t('workshop.share.people')}</h3>
		<form
			class="add"
			onsubmit={(event) => {
				event.preventDefault();
				void add();
			}}
		>
			<TextField label={t('workshop.people.username')} bind:value={username} />
			<Select
				label={t('workshop.share.role')}
				value={role}
				options={roleOptions()}
				onChange={(value) => (role = value)}
			/>
			<Button type="submit" icon="add" disabled={busy || !username.trim()}
				>{t('workshop.share.add')}</Button
			>
		</form>
		<FriendRows
			items={page.people}
			key={(person) => person.name}
			testid="workshop-people"
			none={{ icon: 'friends', text: t('none.people') }}
		>
			{#snippet label(person)}
				<AuthorLink name={person.name} />
				{#if !person.accepted}<span class="invited">{t('workshop.people.invited')}</span>{/if}
			{/snippet}
			{#snippet actions(person)}
				<span class="role">
					<Select
						label={t('workshop.share.roleOf', { name: person.name })}
						hideLabel
						value={person.role}
						options={roleOptions()}
						disabled={busy}
						action={handsOverTo(person)
							? {
									value: 'hand-over' as ShareRole,
									label: t('workshop.people.handOver'),
									run: () => {
										next = person.name;
										handingOver = true;
									}
								}
							: undefined}
						onChange={(to) => void people({ action: 'invite', name: person.name, role: to })}
					/>
				</span>
				<IconButton
					icon="close"
					label={t('workshop.people.remove', { name: person.name })}
					disabled={busy}
					onclick={() => void people({ action: 'remove', name: person.name })}
				/>
			{/snippet}
		</FriendRows>
		<p class="note">{t('workshop.share.note')}</p>
		<BetaCodeCard
			id={item.id}
			betaCode={page.betaCode ?? { uses: 0 }}
			{busy}
			onChange={(to) => void share(to)}
		/>
	</div>
</Dialog>

<ConfirmDialog
	bind:open={handingOver}
	title={t('workshop.people.handOverTitle', { item: item.name, name: next })}
	description={t('workshop.people.handOverText', { name: next })}
	danger
	onConfirm={() => void handOver()}
/>

<style>
	.share {
		display: grid;
		gap: var(--space-3);
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
	h3 {
		margin: var(--space-2) 0 0;
		font-size: 1.05em;
		color: var(--heading);
	}
	.add {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--space-2);
	}
	.add > :global(:first-child) {
		grid-column: 1 / -1;
	}
	.role {
		width: 10.5em;
		flex: none;
	}
	.invited {
		display: block;
		color: var(--on-surface-muted);
		font-size: 0.9em;
		font-weight: var(--text-weight);
	}
	.note {
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
