<script lang="ts">
	import { onMount } from 'svelte';
	import { STATUS_URL } from '#lib/core/brand.ts';
	import type { ResolvedPathname } from '$app/types';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { maintenance } from '#lib/features/maintenance/maintenance.svelte.ts';
	import { adminStatus } from '#lib/features/admin/admin-status.svelte.ts';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { messagesWaiting } from '#lib/features/messages/waiting.svelte.ts';
	import { newsWaiting } from '#lib/features/news/waiting.svelte.ts';
	import { rulingsWaiting } from '#lib/features/rulings/waiting.svelte.ts';
	import BuildLine from '#lib/features/about/BuildLine.svelte';
	import { installApp } from '#lib/features/settings/install-app.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import RailTabs from '#lib/ui/primitives/RailTabs.svelte';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import { profileDialog } from '#lib/features/player/profile-dialog.svelte.ts';
	import NavActions from './NavActions.svelte';
	import {
		FORUM_ITEM,
		FRIENDS_ITEM,
		GROUPS_ITEM,
		isCurrent,
		MESSAGES_ITEM,
		navHref,
		NEWS_ITEM,
		PROFILE_ITEM,
		REPORTS_ITEM,
		RULINGS_ITEM,
		sectionOf,
		SERVER_ITEM,
		type NavItem,
		type NavSection
	} from './nav.ts';
	import { navGroups } from './nav-groups.ts';
	import { hasRow } from './nav-rows.ts';
	import { roomNow } from '#lib/features/room/room-now.svelte.ts';
	import { showsAppShell } from './shell.ts';

	interface Props {
		/** Called after a choice, e.g. to close the drawer. */
		onChoose?: () => void;
	}

	let { onChoose }: Props = $props();

	onMount(() => newsWaiting.check());

	/**
	 * A place is a plain link, but over a game the Profile opens as its dialog, so changing a name
	 * or a look doesn't leave the board (Trevor, 2027-01-01: no Profile button in Settings).
	 */
	function choose(event: MouseEvent, item: NavItem) {
		onChoose?.();
		if (item.id !== PROFILE_ITEM.id || showsAppShell(page.data)) return;
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		profileDialog.show();
	}

	/** In someone else's room, Room is that one, not a new one of this device's own. */
	const hrefOf = (item: NavItem): ResolvedPathname =>
		item.path === '/room' ? (roomNow.href as ResolvedPathname) : navHref(item.path);

	const label = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);

	const groups = $derived(navGroups());
	const sections = $derived(groups.flat());

	/** The section picked on this page; the next page opens the menu on its own section. */
	let picked = $state<{ path: string; section: NavSection['id'] }>();
	// Gone once they leave it, so coming back (the Room's bar) shows where they are again.
	afterNavigate(({ from, to }) => {
		if (from?.url.pathname !== to?.url.pathname) picked = undefined;
	});
	const section = $derived(
		picked?.path === page.url.pathname ? picked.section : sectionOf(groups, page.url.pathname)
	);

	/**
	 * What waits for an answer in a place: on Friends its Waiting for you card (plan F1, F4, F9),
	 * on Groups the requests to join this account's own groups (plan M119) and the groups with
	 * something unread.
	 */
	interface Waiting {
		count: number;
		/** It needs attention. */
		warn?: boolean;
		testid: string;
	}
	const waiting = $derived<Record<string, Waiting | undefined>>({
		[FRIENDS_ITEM.id]: { count: friends.waiting, testid: 'friend-requests-count' },
		[MESSAGES_ITEM.id]: { count: messagesWaiting.count, warn: true, testid: 'messages-count' },
		[REPORTS_ITEM.id]: { count: adminStatus.reportCount, warn: true, testid: 'reports-count' },
		[NEWS_ITEM.id]: { count: newsWaiting.count, testid: 'news-count' },
		[RULINGS_ITEM.id]: { count: rulingsWaiting.questions, warn: true, testid: 'rulings-count' },
		[FORUM_ITEM.id]: { count: adminStatus.hiddenPosts, warn: true, testid: 'forum-count' },
		[SERVER_ITEM.id]: {
			count: adminStatus.serverCount + (maintenance.plan ? 1 : 0),
			warn: true,
			testid: 'server-count'
		},
		[GROUPS_ITEM.id]: {
			count: friends.groupRequests + messagesWaiting.groups,
			warn: messagesWaiting.groups > 0,
			testid: 'groups-count'
		}
	});

	/** The rail's tiles, each counting everything that waits in its places. */
	const rail = $derived(
		groups.map((group) =>
			group.map(({ id, label: name, icon, items }) => {
				const here = items.flatMap((item) => waiting[item.id] ?? []);
				return {
					value: id,
					label: label(name),
					icon,
					count: here.reduce((sum, each) => sum + each.count, 0),
					warn: here.some((each) => each.warn && each.count > 0)
				};
			})
		)
	);
</script>

<!-- Built as the game's pane is (Trevor, 2026-12-23, "A: Rail and list"): the sections on a rail,
     the chosen one's places beside it, so the menu hardly ever scrolls. A place is a row, and
     plain links, so a screen that must confirm leaving catches them in the root layout. -->
<div class="nav-list">
	<RailTabs
		bind:value={() => section, (value) => (picked = { path: page.url.pathname, section: value })}
		groups={rail}
		label={t('shell.navSections')}
	>
		{#snippet panel(id: NavSection['id'])}
			{@const shown = sections.find((each) => each.id === id)}
			{#if shown}
				<div class="places" data-own-scroll {@attach moreGlow}>
					<ul aria-label={label(shown.label)}>
						{#each shown.items.filter(hasRow) as item (item.id)}
							{@const here = waiting[item.id]}
							<li>
								<a
									href={hrefOf(item)}
									aria-current={isCurrent(item, page.url.pathname) ? 'page' : undefined}
									onclick={(event) => choose(event, item)}
								>
									<span>{label(item.label)}</span>
									{#if here && here.count > 0}<CountBadge {...here} />{/if}
								</a>
							</li>
							{#if item.id === 'faq'}
								<!-- Its own site (worker/status/), so it opens beside the app. -->
								<li>
									<a
										href={STATUS_URL}
										target="_blank"
										rel="external noopener"
										onclick={() => onChoose?.()}
									>
										<span>{t('shell.status')}</span>
										<span class="away"><Icon name="openInNewTab" label={t('shell.newTab')} /></span>
									</a>
								</li>
							{/if}
						{/each}
					</ul>
					{#if id === 'app'}
						<div class="app-end">
							<!-- While this browser can install the app (Trevor, 2026-11-16: option B). -->
							{#if installApp.route}
								<Button
									variant="quiet"
									icon="installApp"
									align="start"
									data-testid="nav-action-install"
									onclick={() => {
										onChoose?.();
										installApp.start();
									}}>{t('shell.installApp')}</Button
								>
							{/if}
							<BuildLine />
						</div>
					{/if}
				</div>
			{/if}
		{/snippet}
	</RailTabs>
</div>
<NavActions {onChoose} />

<style>
	/* The room between the logo and the buttons at the foot; each column scrolls by itself. */
	.nav-list {
		display: flex;
		flex: 1;
		min-height: 0;
		/* The rail's icons close to under the hamburger's lines (Trevor, 2026-12-26: "a little far
		   from the left side"): narrower than a pane's and half the menu's inset further out. It
		   widens with the text size for its longest name, but stops before the places beside it
		   have less room than they did. */
		--rail-width: clamp(calc(3.75 * var(--u)), 3.5rem, calc(4.5 * var(--u)));
		margin-inline-start: calc(-0.5 * var(--menu-inset));
	}
	.places {
		flex: 1;
		min-height: 0;
		padding-inline-start: var(--space-2);
		overflow-y: auto;
	}
	ul {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.app-end {
		display: grid;
		gap: var(--space-2);
		margin-top: var(--space-2);
		padding-top: var(--space-3);
		border-top: 1px solid var(--border);
	}
	a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border-radius: var(--radius-sm);
		color: var(--on-surface-muted);
		font-family: var(--font-control);
		text-decoration: none;
	}
	.away {
		display: grid;
		--icon-size: 1.1em;
	}
	/* As the rail marks its chosen tile. */
	a[aria-current='page'] {
		background: var(--surface-selected);
		color: var(--heading);
		-webkit-text-stroke: var(--chosen-stroke);
	}
	@media (hover: hover) and (pointer: fine) {
		a:not([aria-current='page']):hover {
			background: var(--surface-hover);
			color: var(--on-surface);
		}
	}
</style>
