<script module lang="ts">
	export interface Props {
		/** In the drawer: the accounts open in a sheet, where the sidebar's point at this row. */
		sheet?: boolean;
		/** Called when choosing an account leaves the screen, to close the drawer. */
		onChoose?: () => void;
	}
</script>

<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PersonAvatar from '#lib/features/friends/PersonAvatar.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import { shownEmail } from '#lib/ui/streamer-mode.ts';
	import AccountPill from './AccountPill.svelte';
	import { account } from './account.svelte.ts';
	import { ensureSignedIn } from './sign-in-page.ts';

	/** What `NavAccount` shows: who is signed in, opening the accounts on this device. */
	let { sheet = false, onChoose }: Props = $props();

	let open = $state(false);
	let row = $state<HTMLElement>();
	const user = $derived(account.user);
	const name = $derived(
		user ? (user.username ?? shownEmail(user.email)) : t('account.switch.signIn')
	);

	function choose(): void {
		if (user || account.others > 0) open = !open;
		else {
			onChoose?.();
			void ensureSignedIn(t('account.switch.signInReason'));
		}
	}
</script>

<button
	type="button"
	bind:this={row}
	aria-haspopup={user || account.others > 0 ? 'dialog' : undefined}
	aria-expanded={user || account.others > 0 ? open : undefined}
	disabled={account.status === 'checking'}
	data-testid="nav-account"
	onclick={choose}
>
	<span class="face">
		{#if user}<PersonAvatar person={user} />{:else}<Icon name="account" />{/if}
	</span>
	<span class="name">{account.status === 'checking' ? '' : name}</span>
	<AccountPill
		admin={account.adminAccount}
		moderator={account.moderator !== undefined}
		pro={account.pro}
	/>
	{#if user}<span class="swap"><Icon name="changeKind" /></span>{/if}
</button>
<LazyDialog
	load={() => import('./AccountsPanel.svelte')}
	bind:open
	{sheet}
	{onChoose}
	anchor={row}
/>

<style>
	button {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding: 0 var(--space-3) 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-md);
		background-color: transparent;
		color: var(--on-surface);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.face {
		display: grid;
		place-items: center;
		flex: none;
		inline-size: calc(2.25 * var(--u));
		block-size: calc(2.25 * var(--u));
	}
	.name {
		flex: 1;
		min-inline-size: 0;
		overflow: hidden;
		color: var(--heading);
		font-family: var(--font-control);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.swap {
		flex: none;
	}
</style>
