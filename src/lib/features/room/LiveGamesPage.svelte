<script lang="ts">
	import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
	import { alignmentWord } from '#lib/features/reference/game-words.svelte.ts';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import type { LiveGame } from '#lib/core/sync/live-games.ts';
	import { phaseText } from '#lib/features/reference/phase-text.ts';
	import { adminAccess } from '#lib/features/account/admin-access.svelte.ts';
	import AdminGate from '#lib/features/account/AdminGate.svelte';
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import DataTable from '#lib/ui/table/DataTable.svelte';
	import type { DataColumn } from '#lib/ui/table/data-column.ts';
	import type { ColumnFilter } from '#lib/ui/table/column-filter.ts';
	import { listLiveGames } from './live-games-api.ts';

	// Live games, at /live-games (plan J31, Trevor 2026-10-26): every open room, for admin
	// accounts. A row opens the room read-only and unseen; the Worker decides who may list them.

	const access = $derived(adminAccess.current);
	/** The list didn't come, and there is none to show. */
	let failed = $state(false);
	let games = $state<LiveGame[]>();
	let columnFilters = $state<Partial<Record<Column, ColumnFilter>>>({});

	const time = $derived(
		new Intl.DateTimeFormat(locale.current, { dateStyle: 'short', timeStyle: 'short' })
	);

	const scriptName = (g: LiveGame) => g.preview.script?.name || t('common.none');
	const storyteller = (g: LiveGame) => g.preview.storyteller || t('common.none');
	/** Over (and who won), or the phase the board is in. */
	const gameState = (g: LiveGame) => {
		if (g.ended) {
			const winner = g.ended.winner;
			if (!winner) return t('room.liveGames.gameOver');
			// Each room's own game names its teams (Villagers in Werewolf).
			return t('room.liveGames.teamWon', {
				team: alignmentWord(winner, rulesetOf({ meta: { ruleset: g.preview.script?.ruleset } }))
			});
		}
		return g.phase ? phaseText(g.phase) : t('common.none');
	};
	/** Who is connected now: an open room nobody is in is a game left, not one being played. */
	const connected = (g: LiveGame) => {
		if (g.storyteller && g.phones) {
			return t('room.liveGames.storytellerAndPhones', { count: g.phones });
		}
		if (g.storyteller) return t('room.liveGames.storytellerHere');
		if (g.phones) return t('room.liveGames.phonesHere', { count: g.phones });
		return t('common.none');
	};
	const opened = (g: LiveGame) =>
		g.opened === undefined ? t('common.none') : time.format(g.opened);
	const seated = (g: LiveGame) =>
		g.preview.seats === undefined
			? t('common.none')
			: t('room.liveGames.seatedOf', { seated: g.preview.seated ?? 0, seats: g.preview.seats });

	type Column =
		| 'code'
		| 'script'
		| 'storyteller'
		| 'state'
		| 'connected'
		| 'seated'
		| 'games'
		| 'opened'
		| 'active';
	const columns = $derived<DataColumn<Column, LiveGame>[]>([
		{
			id: 'code',
			flush: true,
			label: t('room.liveGames.code'),
			width: 'minmax(4.25rem, 8fr)',
			value: (g) => formatRoomCode(g.code)
		},
		{
			id: 'script',
			flush: true,
			label: t('room.liveGames.script'),
			rowHeader: true,
			width: 'minmax(6rem, 26fr)',
			value: scriptName
		},
		{
			id: 'storyteller',
			flush: true,
			label: t('room.liveGames.storyteller'),
			width: 'minmax(4rem, 10fr)',
			wide: true,
			value: storyteller
		},
		{
			id: 'state',
			flush: true,
			label: t('room.liveGames.state'),
			width: 'minmax(4.25rem, 16fr)',
			value: gameState
		},
		{
			id: 'connected',
			flush: true,
			label: t('room.liveGames.connected'),
			width: 'minmax(4.75rem, 11fr)',
			wide: true,
			value: connected
		},
		{
			id: 'seated',
			align: 'end',
			flush: true,
			label: t('room.liveGames.seated'),
			width: 'minmax(3rem, 8fr)',
			wide: true,
			wider: true,
			value: seated
		},
		{
			id: 'games',
			align: 'end',
			flush: true,
			label: t('room.liveGames.games'),
			width: 'minmax(3rem, 6fr)',
			wide: true,
			wider: true,
			value: (g) => g.games
		},
		{
			id: 'opened',
			flush: true,
			label: t('room.liveGames.opened'),
			width: 'minmax(5.5rem, 12fr)',
			wide: true,
			wider: true,
			value: (g) => g.opened ?? 0
		},
		{
			id: 'active',
			flush: true,
			label: t('room.liveGames.active'),
			width: 'minmax(5.5rem, 12fr)',
			wide: true,
			value: (g) => g.active
		}
	]);

	$effect(() => {
		if (access === 'open') untrack(() => void load());
	});

	async function load() {
		try {
			const list = await listLiveGames();
			if (!list) throw new Error('refused');
			games = list.games;
			failed = false;
		} catch {
			if (!(await adminAccess.stillAdmin())) return;
			if (games) toast(t('room.liveGames.loadFailed'), t('reports.sendFailedDetail'));
			else failed = true;
		}
	}

	function watch(game: LiveGame) {
		void goto(resolve('/live-games/[code]', { code: game.code }));
	}
</script>

<!-- Refresh is always there, disabled until it applies, so nothing moves when the list appears. -->
<Page title={t('room.liveGames.title')}>
	{#snippet actions()}
		<IconButton
			icon="refresh"
			label={t('errors.diag.refresh')}
			disabled={access !== 'open' || !games}
			onclick={load}
		/>
	{/snippet}
	<AdminGate text={t('room.liveGames.adminsOnly')} {failed} onRetry={() => void load()}>
		<DataTable
			label={t('room.liveGames.title')}
			{columns}
			rows={games ?? []}
			key={(g) => g.code}
			bind:columnFilters
			narrow="hide"
			fit="container"
			hideKey="live-games"
			pageSize={50}
			none={games ? { icon: 'grimoire', text: t('none.games') } : { text: t('account.loading') }}
			testid="live-games"
		>
			{#snippet cell(game, column)}
				<!-- Every cell opens the same room, so a tap anywhere on the row does; only the
				     script is in the tab order. -->
				<button
					type="button"
					class="open"
					class:end={column.align === 'end'}
					tabindex={column.id === 'script' ? undefined : -1}
					onclick={() => watch(game)}
				>
					{#if column.id === 'code'}
						{formatRoomCode(game.code)}
					{:else if column.id === 'script'}
						{scriptName(game)}
					{:else if column.id === 'storyteller'}
						{storyteller(game)}
					{:else if column.id === 'state'}
						{gameState(game)}
					{:else if column.id === 'connected'}
						{connected(game)}
					{:else if column.id === 'seated'}
						{seated(game)}
					{:else if column.id === 'games'}
						{game.games}
					{:else if column.id === 'opened'}
						{opened(game)}
					{:else}
						{time.format(game.active)}
					{/if}
				</button>
			{/snippet}
		</DataTable>
	</AdminGate>
</Page>

<style>
	.open {
		width: 100%;
		height: 100%;
		min-height: var(--tap-target);
		padding: var(--row-pad) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	.open.end {
		text-align: end;
	}
	:global([data-testid='live-games'] tr:has(.open:hover)) {
		background: var(--surface-hover);
	}
</style>
