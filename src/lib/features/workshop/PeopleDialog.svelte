<script lang="ts">
	import type { PeopleChange, WorkshopPerson } from '#lib/core/workshop/workshop-people.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import AuthorLink from './AuthorLink.svelte';

	/**
	 * Who works on an item, or is on a team (mockups-9, Trevor 2026-12-22, option A): the owner
	 * first, then everyone with what they are, and inviting by username. Someone who can't change
	 * the list sees it with Leave on their own row.
	 */
	interface Props {
		open: boolean;
		title: string;
		note: string;
		people: readonly WorkshopPerson[];
		/** What someone who accepted is called: a collaborator, or a member. */
		role: string;
		/** Whose item it is; a team lists only its members. */
		owner?: string;
		/** Invites or removes someone; left out for someone who can't. */
		onChange?: (change: PeopleChange) => Promise<void>;
		/** Asks before the item goes to this collaborator; the owner's alone. */
		onHandOver?: (name: string) => void;
		/** Asks before the signed-in person leaves. */
		onLeave?: () => void;
	}
	let {
		open = $bindable(),
		title,
		note,
		people,
		role,
		owner,
		onChange,
		onHandOver,
		onLeave
	}: Props = $props();

	interface Row extends WorkshopPerson {
		owner?: boolean;
	}
	const rows = $derived<Row[]>([
		...(owner === undefined ? [] : [{ name: owner, accepted: true, owner: true }]),
		...people
	]);
	const you = $derived(account.user?.username?.toLowerCase());

	let username = $state('');
	let busy = $state(false);

	async function change(action: 'invite' | 'remove', name: string) {
		if (!onChange || busy) return;
		busy = true;
		try {
			await onChange({ action, name });
			if (action === 'invite') username = '';
		} catch (e) {
			toast(t('workshop.people.failed'), errorMessage(e));
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open {title}>
	<div class="people">
		<FriendRows items={rows} key={(row) => row.name} testid="workshop-people">
			{#snippet label(row)}
				<AuthorLink name={row.name} />
				<span class="role"
					>{row.owner
						? t('workshop.people.owner')
						: row.accepted
							? role
							: t('workshop.people.invited')}</span
				>
			{/snippet}
			{#snippet actions(row)}
				{#if row.owner}
					<!-- Nobody removes the owner. -->
				{:else if onChange}
					{#if onHandOver && row.accepted}
						<Button
							variant="quiet"
							icon="transfer"
							disabled={busy}
							onclick={() => onHandOver(row.name)}>{t('workshop.people.handOver')}</Button
						>
					{/if}
					<IconButton
						icon="close"
						label={t('workshop.people.remove', { name: row.name })}
						disabled={busy}
						onclick={() => void change('remove', row.name)}
					/>
				{:else if onLeave && row.name.toLowerCase() === you}
					<Button variant="quiet" onclick={onLeave}>{t('workshop.people.leave')}</Button>
				{/if}
			{/snippet}
		</FriendRows>
		{#if onChange}
			<form
				class="invite"
				onsubmit={(event) => {
					event.preventDefault();
					if (username.trim()) void change('invite', username.trim());
				}}
			>
				<TextField label={t('workshop.people.username')} bind:value={username} />
				<Button type="submit" icon="add" disabled={busy || !username.trim()}
					>{t('workshop.people.invite')}</Button
				>
			</form>
		{/if}
		<p class="note">{note}</p>
	</div>
</Dialog>

<style>
	.people {
		display: grid;
		gap: var(--space-3);
	}
	.role {
		display: block;
		color: var(--on-surface-muted);
		font-size: 0.9em;
		font-weight: var(--text-weight);
	}
	.invite {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--space-2);
	}
	.note {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
