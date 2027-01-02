<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import type { PublicGame } from '#lib/core/sync/public-games.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { friends } from '#lib/features/friends/friends.svelte.ts';
	import { groups } from '#lib/features/groups/groups.svelte.ts';
	import { gameText, seatsText } from '#lib/features/public-games/public-game-text.ts';
	import { publicGamesNow } from '#lib/features/public-games/public-games-api.ts';
	import { roomJoinPath } from '#lib/features/room/join-link.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { onNowRows, type OnNowRow } from './on-now.ts';

	/**
	 * Home's On now (plan M191): the games someone could join this minute. Its room is kept from
	 * the start and every list arrives together, so no row moves from under a finger.
	 */
	const WAIT_MS = 3000;
	let open = $state.raw<readonly PublicGame[]>();
	let waited = $state(false);
	onMount(() => {
		void groups.load();
		publicGamesNow().then(
			(games) => (open = games),
			() => (open = [])
		);
		const timer = setTimeout(() => (waited = true), WAIT_MS);
		return () => clearTimeout(timer);
	});

	const signedIn = $derived(account.status === 'signed-in');
	const ready = $derived(
		waited ||
			(!!open && account.status !== 'checking' && (!signedIn || (!!friends.data && !!groups.data)))
	);
	const rows = $derived(
		ready
			? onNowRows(
					(signedIn && friends.data?.invites) || [],
					(signedIn && groups.data) || [],
					open ?? []
				)
			: undefined
	);

	const titleOf = (row: OnNowRow) =>
		(row.kind === 'invite'
			? row.invite.title
			: row.kind === 'group'
				? row.game.title
				: row.game.listing.name) || t('shell.home.aGame');
	const lineOf = (row: OnNowRow) => {
		const name = row.person.username ?? t('friends.noUsername');
		if (row.kind === 'invite') return t('shell.home.invited', { name });
		if (row.kind === 'group') return t('shell.home.inGroup', { name, group: row.group });
		return t('shell.home.public', { game: gameText(row.game), seats: seatsText(row.game) });
	};
	const hrefOf = (row: OnNowRow): ResolvedPathname =>
		row.kind === 'public'
			? resolve('/public-games/[code]', { code: row.room })
			: row.kind === 'group'
				? resolve('/join/[code]', { code: row.room })
				: roomJoinPath(row.room);
</script>

{#snippet label(row: OnNowRow)}
	<span class="title">{titleOf(row)}</span>
	<span class="line">{lineOf(row)}</span>
{/snippet}
{#snippet actions(row: OnNowRow)}
	<Button
		variant={row.kind === 'invite' ? 'accent' : 'quiet'}
		href={hrefOf(row)}
		aria-label={t('shell.home.join', { name: titleOf(row) })}>{t('friends.invites.join')}</Button
	>
{/snippet}

<PageSection title={t('shell.home.onNow')}>
	{#snippet aside()}
		<Button variant="quiet" href={`${resolve('/join-game')}#public` as ResolvedPathname}
			>{t('shell.home.publicGames')}</Button
		>
	{/snippet}
	<div class="rows">
		<FriendRows
			items={rows}
			key={(row) => row.room}
			testid="on-now"
			none={{ icon: 'players', text: t('none.games') }}
			person={(row) => row.person}
			{label}
			{actions}
		/>
	</div>
</PageSection>

<style>
	/* Three rows (ON_NOW_ROWS) whatever has arrived, so what is under it on a phone stays put. */
	.rows {
		--lines: 2px; /* px-ok: the hairlines between the rows */
		min-height: calc(3 * (2.5 * var(--icon-size) + 2 * var(--space-2)) + var(--lines));
	}
	.title,
	.line {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.line {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.85rem;
	}
</style>
