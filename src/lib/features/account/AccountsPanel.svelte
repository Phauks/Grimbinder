<script module lang="ts">
	export interface Props {
		open?: boolean;
		sheet?: boolean;
		anchor?: HTMLElement;
		onChoose?: () => void;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import { leaveTo, leaveWithoutAsking, showsAppShell } from '#lib/features/shell/shell.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Popover from '#lib/ui/primitives/Popover.svelte';
	import { shownEmail } from '#lib/ui/streamer-mode.ts';
	import AccountPill from './AccountPill.svelte';
	import SignInForm from './SignInForm.svelte';
	import { MAX_DEVICE_ACCOUNTS, type DeviceAccount } from './account-protocol.ts';
	import { account } from './account.svelte.ts';
	import { deviceAccounts } from './device-accounts.ts';

	/**
	 * The accounts signed in on this device (`NavAccount`): switch, add another, and sign out of
	 * one or all. Another account coming into use leaves the game on this screen first, once that
	 * is confirmed, and the page then reloads with that account's own things (storage-slot.ts).
	 */
	let { open = $bindable(false), sheet = false, anchor, onChoose }: Props = $props();

	let list = $state.raw<DeviceAccount[]>([]);
	let busy = $state(false);
	let error = $state('');
	let adding = $state(false);
	/** What waits for leaving the game to be confirmed. */
	let asked = $state.raw<{ title: string; note: string; go: () => Promise<void> }>();
	let asking = $state(false);

	const nameOf = (one: Pick<DeviceAccount, 'username' | 'email'>) =>
		one.username ?? shownEmail(one.email);
	const inUse = $derived(account.user ? nameOf(account.user) : '');
	const inGame = $derived(!showsAppShell(page.data));
	/** Until the list is here: the account in use, so the panel opens at its usual look. */
	const rows = $derived(
		list.length > 0 || !account.user
			? list
			: [{ ...account.user, inUse: true, admin: account.admin, pro: account.pro }]
	);

	async function run(action: () => Promise<unknown>): Promise<void> {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await action();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	const load = async () => (list = await deviceAccounts.list());
	$effect(() => {
		if (open) untrack(() => void run(load));
	});

	/** Runs `go`, which brings another account into use, off any game; `note` is always asked. */
	function leaving(title: string, go: () => Promise<void>, note = ''): void {
		if (inGame || note) {
			const leaves = inGame ? t('account.switch.leavesGame', { name: inUse }) : '';
			asked = { title, note: [note, leaves].filter(Boolean).join(' '), go };
			asking = true;
		} else leaveTo(() => void run(go));
	}

	function confirmed(): void {
		const go = asked?.go;
		if (!go) return;
		if (!inGame) return leaveTo(() => void run(go));
		void run(async () => {
			await go();
			open = false;
			onChoose?.();
			leaveWithoutAsking(() => void goto(resolve('/')));
		});
	}

	function choose(one: DeviceAccount): void {
		if (one.inUse) {
			open = false;
			return;
		}
		leaving(t('account.switch.title', { name: nameOf(one) }), async () => {
			try {
				await deviceAccounts.switchTo(one.id);
			} catch (e) {
				// Signed out of from another device: it leaves the list.
				await load().catch(() => undefined);
				throw e;
			}
		});
	}

	function signOut(one: DeviceAccount): void {
		const go = async () => {
			await deviceAccounts.signOut(one.id);
			await load();
			if (list.length === 0) open = false;
		};
		const next = list.find((other) => !other.inUse);
		if (one.inUse && next)
			leaving(
				t('account.switch.signOutTitle', { name: nameOf(one) }),
				go,
				t('account.switch.next', { name: nameOf(next) })
			);
		else void run(go);
	}

	const signOutOfAll = () =>
		run(async () => {
			await deviceAccounts.signOutOfAll();
			list = [];
			open = false;
		});

	function add(): void {
		leaving(t('account.switch.addTitle'), async () => {
			open = false;
			await tick();
			adding = true;
		});
	}

	// Signed in to another one: the sheet has done its work.
	let addedTo: string | undefined;
	$effect(() => {
		if (!adding) addedTo = account.user?.id;
		else if (account.user && account.user.id !== addedTo) adding = false;
	});
</script>

{#snippet accounts()}
	<div class="accounts" data-testid="accounts-panel">
		<ul aria-busy={busy}>
			{#each rows as one (one.id)}
				<li class:current={one.inUse}>
					<button
						type="button"
						class="choose"
						aria-current={one.inUse ? 'true' : undefined}
						disabled={busy}
						onclick={() => choose(one)}
					>
						<span class="face"><PersonAvatar person={one} /></span>
						<span class="who">
							<span class="line"
								><span class="name">{nameOf(one)}</span><AccountPill
									admin={one.admin}
									pro={one.pro}
								/></span
							>
							<span class="email">{shownEmail(one.email)}</span>
						</span>
						<span class="tick"
							>{#if one.inUse}<Icon name="check" />{/if}</span
						>
					</button>
					<IconButton
						icon="signOut"
						label={t('account.switch.signOutOf', { name: nameOf(one) })}
						disabled={busy}
						onclick={() => signOut(one)}
					/>
				</li>
			{/each}
		</ul>
		<!-- Always there, so an error never moves what is under it. -->
		<p class="error" role="status">{error}</p>
		<Button icon="add" disabled={busy || rows.length >= MAX_DEVICE_ACCOUNTS} onclick={add}
			>{t('account.switch.add')}</Button
		>
		<Button
			variant="quiet"
			icon="signOut"
			disabled={busy || rows.length < 2}
			onclick={() => void signOutOfAll()}>{t('account.switch.signOutOfAll')}</Button
		>
	</div>
{/snippet}

{#if sheet}
	<BottomSheet bind:open title={t('account.switch.accounts')}>{@render accounts()}</BottomSheet>
{:else}
	<Popover bind:open title={t('account.switch.accounts')} {anchor}>{@render accounts()}</Popover>
{/if}
<BottomSheet bind:open={adding} title={t('account.switch.add')}>
	<SignInForm
		bare
		reason={account.user
			? t('account.switch.addReason', { name: inUse })
			: t('account.switch.signInReason')}
	/>
</BottomSheet>
<ConfirmDialog
	bind:open={asking}
	title={asked?.title ?? ''}
	description={asked?.note ?? ''}
	onConfirm={confirmed}
/>

<style>
	.accounts {
		display: grid;
		gap: var(--space-2);
	}
	ul {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		border-radius: var(--radius-md);
	}
	li.current {
		background: var(--surface-selected);
	}
	.choose {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-inline-size: 0;
		min-block-size: calc(var(--tap-target) * 1.2);
		padding: var(--space-1) var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background-color: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.face {
		display: grid;
		place-items: center;
		flex: none;
		inline-size: calc(2.5 * var(--u));
		block-size: calc(2.5 * var(--u));
	}
	.who {
		flex: 1;
		display: grid;
		min-inline-size: 0;
	}
	.line {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
	}
	.name,
	.email {
		min-inline-size: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name {
		color: var(--heading);
		font-family: var(--font-control);
	}
	.email {
		color: var(--on-surface-muted);
		font-family: var(--font-account);
		font-size: 0.85rem;
	}
	/* Kept beside every account, so the names line up. */
	.tick {
		display: grid;
		flex: none;
		inline-size: 1.25rem;
		color: var(--heading);
	}
	.error {
		margin: 0;
		min-block-size: 1lh;
		color: var(--evil-text);
		font-family: var(--font-account);
	}
</style>
