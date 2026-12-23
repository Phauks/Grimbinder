<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { installApp } from '#lib/features/settings/install-app.svelte.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import { FORUM_OPEN } from '#lib/core/forum/forum.ts';
	import { PLANS_OPEN } from '#lib/core/payments/plans.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { adminStatus } from '#lib/features/admin/admin-status.svelte.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { messagesWaiting } from '#lib/features/messages/waiting.svelte.ts';
	import { rulingsWaiting } from '#lib/features/rulings/waiting.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import {
		PROFILE_ITEM,
		PLANS_ITEM,
		ACCOUNTS_ITEM,
		APP_ITEMS,
		FORUM_ITEM,
		FRIENDS_ITEM,
		MESSAGES_ITEM,
		GAME_HISTORY_ITEM,
		GROUPS_ITEM,
		HISTORY_ITEM,
		HOME_ITEM,
		isCurrent,
		navHref,
		NAV_SECTIONS,
		REPORTS_ITEM,
		RULINGS_ITEM,
		LIVE_GAMES_ITEM,
		SERVER_ITEM,
		TEST_ROOM_ITEM,
		type MoreNavItem,
		type NavItem
	} from './nav.ts';
	import { openSettings, showsAppShell } from './shell.ts';
	import { updateCheck } from '#lib/features/about/update-check.svelte.ts';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import BuildLine from '#lib/features/about/BuildLine.svelte';
	import { reportWithDiagnostics } from '#lib/features/errors/report-with-diagnostics.ts';
	import { appFullScreen } from '#lib/ui/full-screen.svelte.ts';

	interface Props {
		/** Called after a choice, e.g. to close the drawer. */
		onChoose?: () => void;
	}

	let { onChoose }: Props = $props();

	const label = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);

	/**
	 * Something the menu does rather than a place it goes: opens a modal or changes the app's
	 * state. Each is a Button under the sections; only locations are menu rows (Trevor,
	 * 2026-10-29: "modals get buttons, locations get the current").
	 */
	interface NavAction {
		id: string;
		label: string;
		icon: IconSlot;
		/** The one to notice: Update now while a build waits. */
		accent?: boolean;
		disabled?: boolean;
		/** Its answer shows on the button, so the menu stays open. */
		staysOpen?: boolean;
		/** A switch's state, for Full screen. */
		pressed?: boolean;
		run: () => void;
	}

	/** Check for updates, which becomes Update now while a build waits (Trevor, 2026-12-23). */
	const update = $derived<NavAction>({
		id: 'update',
		icon: 'refresh',
		...(updateCheck.offered
			? {
					label: t('shell.updateNow'),
					accent: true,
					run: () => updateCheck.take(!showsAppShell(page.data))
				}
			: {
					label:
						updateCheck.result === 'checking'
							? t('shell.updateChecking')
							: updateCheck.result === 'downloading'
								? t('shell.updating')
								: t('shell.checkUpdates'),
					// Not while checking: a button disabled under the finger that tapped it stays down.
					disabled: updateCheck.result === 'downloading',
					staysOpen: true,
					run: () => void checkForUpdates()
				})
	});

	/** Asks for a newer build; one it finds shows on the button, anything else in a toast. */
	async function checkForUpdates() {
		if (updateCheck.result === 'checking') return;
		const result = await updateCheck.check();
		if (result === 'ready' && updateCheck.offered) return;
		toast(
			t(
				result === 'failed'
					? 'shell.updateCheckFailed'
					: result === 'unsupported'
						? 'shell.updateUnsupported'
						: 'shell.updateCurrent'
			)
		);
	}

	const actions = $derived<NavAction[]>([
		{ id: 'settings', label: t('shell.settings'), icon: 'settings', run: openSettings },
		// Here since the board's ⋯ menu went into its pane (Trevor, 2026-11-18); only where the
		// browser can, and the symbol says on or off.
		...(appFullScreen.available
			? [
					{
						id: 'full-screen',
						label: t('shell.fullScreen'),
						icon: (appFullScreen.on ? 'exitFullScreen' : 'fullScreen') as IconSlot,
						pressed: appFullScreen.on,
						run: () => appFullScreen.toggle()
					}
				]
			: []),
		// Under Settings while this browser can install the app (Trevor, 2026-11-16: option B).
		...(installApp.route
			? [
					{
						id: 'install',
						label: t('settings.installApp'),
						icon: 'installApp' as const,
						run: () => installApp.start()
					}
				]
			: []),
		{
			id: 'report',
			label: t('shell.submitFeedback'),
			icon: 'report',
			run: () => void reportWithDiagnostics()
		},
		update
	]);
</script>

<!-- `href` comes resolved, since the Server and Plans pages' paths have their own type (nav.ts). -->
{#snippet link(item: NavItem | MoreNavItem, href = navHref((item as NavItem).path))}
	<li>
		<a
			{href}
			aria-current={isCurrent(item, page.url.pathname) ? 'page' : undefined}
			onclick={() => onChoose?.()}
		>
			<!-- Each destination's own icon, never the Profile's character (Trevor, 2026-10-30). -->
			<Icon name={item.icon} />
			<span>{label(item.label)}</span>
			<!-- Everything waiting for an answer: on Friends its Waiting for you card (plan F1, F4,
			     F9), on Groups the requests to join this account's own groups (plan M119). -->
			{#if item === FRIENDS_ITEM && friends.waiting > 0}<CountBadge
					count={friends.waiting}
					testid="friend-requests-count"
				/>{/if}
			{#if item === MESSAGES_ITEM && messagesWaiting.count > 0}<CountBadge
					count={messagesWaiting.count}
					warn
					testid="messages-count"
				/>{/if}
			{#if item === RULINGS_ITEM && rulingsWaiting.questions > 0}<CountBadge
					count={rulingsWaiting.questions}
					warn
					testid="rulings-count"
				/>{/if}
			{#if item.id === SERVER_ITEM.id && adminStatus.serverCount > 0}<CountBadge
					count={adminStatus.serverCount}
					warn
					testid="server-count"
				/>{/if}
			{#if item === GROUPS_ITEM && friends.groupRequests > 0}<CountBadge
					count={friends.groupRequests}
					testid="group-requests-count"
				/>{/if}
		</a>
	</li>
{/snippet}

<!-- Opens and closes from its heading, remembered on this device; the sidebar and the drawer
     share the choice (Trevor, 2026-10-29: "items in the left sidebar should be collapsible"). -->
{#snippet section(id: string, title: string, count: number, items: Snippet)}
	<Collapsible {title} level={3} storageKey="nav-{id}" {count}>
		<ul aria-label={title}>{@render items()}</ul>
	</Collapsible>
{/snippet}

<!-- Plain links in labelled sections: a screen that must confirm leaving catches them in the root layout. -->
<div class="nav-list">
	<ul class="top">{@render link(HOME_ITEM)}</ul>
	<div class="sections">
		{#each NAV_SECTIONS as navSection (navSection.id)}
			{#snippet items()}
				{#each navSection.items as item (item.id)}{@render link(item)}{/each}
				{#if FORUM_OPEN && navSection.id === 'games'}{@render link(
						FORUM_ITEM,
						resolve(FORUM_ITEM.path)
					)}{/if}
			{/snippet}
			{@render section(
				navSection.id,
				label(navSection.label),
				navSection.items.length + (FORUM_OPEN && navSection.id === 'games' ? 1 : 0),
				items
			)}
		{/each}
		<!-- Also before an admin's second step is entered: the pages then ask for it. -->
		{#if account.admin || account.secondStep}
			{#snippet adminItems()}
				{@render link(REPORTS_ITEM)}{@render link(LIVE_GAMES_ITEM)}{@render link(
					GAME_HISTORY_ITEM
				)}{@render link(TEST_ROOM_ITEM)}{@render link(ACCOUNTS_ITEM)}{@render link(
					SERVER_ITEM,
					resolve(SERVER_ITEM.path)
				)}{#if !PLANS_OPEN}{@render link(
						PLANS_ITEM,
						resolve(PLANS_ITEM.path)
					)}{/if}{#if !FORUM_OPEN}{@render link(FORUM_ITEM, resolve(FORUM_ITEM.path))}{/if}
			{/snippet}
			{@render section(
				'admin',
				t('shell.navSectionAdmin'),
				6 + (PLANS_OPEN ? 0 : 1) + (FORUM_OPEN ? 0 : 1),
				adminItems
			)}
		{/if}
		<!-- Profile, Messages, Friends and History, last in the sidebar and the drawer alike (2026-10-22). -->
		{#snippet youItems()}
			{@render link(PROFILE_ITEM)}
			{@render link(MESSAGES_ITEM)}
			{@render link(RULINGS_ITEM)}
			{@render link(FRIENDS_ITEM)}
			{@render link(HISTORY_ITEM)}
		{/snippet}
		{@render section('you', t('shell.navSectionYou'), 5, youItems)}
		<!-- The app's own pages, where the footer had them (2026-10-23). -->
		{#snippet appItems()}
			{#if PLANS_OPEN}{@render link(PLANS_ITEM, resolve(PLANS_ITEM.path))}{/if}
			{#each APP_ITEMS as item (item.id)}{@render link(item)}{/each}
		{/snippet}
		{@render section(
			'app',
			t('shell.navSectionApp'),
			APP_ITEMS.length + (PLANS_OPEN ? 1 : 0),
			appItems
		)}
	</div>
	<!-- Settings, Full screen and Submit feedback do something rather than go somewhere, so they
	     are buttons, not menu rows (Trevor, 2026-10-29). -->
	<div class="actions">
		{#each actions as action (action.id)}
			<Button
				icon={action.icon}
				align="start"
				variant={action.accent ? 'accent' : 'solid'}
				disabled={action.disabled}
				aria-pressed={action.pressed}
				data-testid="nav-action-{action.id}"
				onclick={() => {
					if (!action.staysOpen) onChoose?.();
					action.run();
				}}>{action.label}</Button
			>
		{/each}
	</div>
	<BuildLine />
</div>

<style>
	ul {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Section headings are small and muted, above the links. */
	.sections {
		--section-title-size: 0.75rem;
		--collapsible-heading: var(--on-surface-muted);
		margin-top: var(--space-2);
		font-family: var(--font-control);
	}
	/* One full-width column, so the buttons line up whatever their labels. */
	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}
	/* Icon and label at the start, where the links' are (Trevor, 2026-11-06). */
	.actions :global(.button) {
		gap: var(--space-3);
		padding-inline: var(--space-3);
	}
	a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: 0;
		border-radius: var(--radius-md);
		background: none;
		color: var(--on-surface);
		font: inherit;
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
		text-align: start;
		text-decoration: none;
		cursor: pointer;
	}
	a[aria-current='page'] {
		background: var(--surface-raised);
		color: var(--heading);
		box-shadow: inset 3px 0 0 var(--accent-edge);
	}
	@media (hover: hover) and (pointer: fine) {
		a:not([aria-current='page']):hover {
			background: var(--surface-hover);
		}
	}
</style>
