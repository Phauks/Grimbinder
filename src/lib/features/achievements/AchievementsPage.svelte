<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import {
		motionFor,
		UNLOCK_MOTIONS,
		type UnlockChoice,
		type UnlockMotion
	} from '#lib/core/achievements/unlock-motions.ts';
	import { MIN_SHARING } from '#lib/core/workshop/workshop-achievements.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { ensureSignedIn } from '#lib/features/account/sign-in-page.ts';
	import { arrivedGames } from '#lib/features/game/sync/arrived-games.svelte.ts';
	import { gameName } from '#lib/features/history/history-games.ts';
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Columns from '#lib/ui/layout/Columns.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Meter from '#lib/ui/primitives/Meter.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import AchievementList from './AchievementList.svelte';
	import { achievementSets } from './achievement-sets.svelte.ts';
	import { howEarned } from './achievement-text.ts';
	import { openSearch } from '#lib/features/workshop/search-kind.ts';
	import { MyAchievements } from './my-achievements.svelte.ts';
	import {
		inOrder,
		type AchievementOrder,
		type MyAchievement,
		type StatusFilter
	} from './my-set.ts';
	import { setCharacters } from './set-characters.ts';
	import { itemOfSet, ShareCounts } from './share-counts.svelte.ts';
	import { unlocks } from './unlocks.svelte.ts';

	/**
	 * Every achievement in the sets this person has (Trevor, 2026-12-24: "Create separate
	 * achievements page... need better way to navigate"; he picked "A: Sets beside the list"): the
	 * sets on the left with how far each has got, the chosen set's achievements on the right. On a
	 * narrow screen the sets are a drop-down.
	 */
	const ALL = 'all';

	const mine = new MyAchievements();
	$effect(() => {
		// Again whenever the account brings games.
		void arrivedGames.count;
		mine.load();
	});

	const wide = new MediaQuery('min-width: 64rem', true);
	let chosen = $state<string>(ALL);
	let status = $state<StatusFilter>('all');
	let order = $state<AchievementOrder>('set');
	let search = $state('');

	const counts = new ShareCounts();
	const items = $derived(mine.sets.flatMap(({ set }) => itemOfSet(set.id) ?? []).join(' '));
	$effect(() => {
		// Again as someone signs in or out: whether they are counted is theirs.
		if (account.status === 'checking') return;
		void counts.load(items ? items.split(' ') : []);
	});
	$effect(() => {
		if (mine.loaded && counts.on) void counts.update(mine.sets);
	});

	const motions = $derived<{ value: UnlockChoice; label: string }[]>([
		{ value: 'random', label: t('achievements.motion.random') },
		...UNLOCK_MOTIONS.map((value) => ({ value, label: t(`achievements.motion.${value}`) }))
	]);
	let played: UnlockMotion | undefined;
	function playMotion() {
		played = motionFor(playerSettings.current.unlockMotion, played);
		unlocks.tryOut(played);
	}
	/** Choosing one plays it, so nobody chooses by its name alone. */
	function chooseMotion(choice: UnlockChoice) {
		playerSettings.update({ unlockMotion: choice });
		playMotion();
	}

	let turning = $state(false);
	async function count(on: boolean) {
		if (!(await ensureSignedIn(t('achievements.count.signIn')))) return;
		turning = true;
		try {
			await counts.turn(on, mine.sets);
		} catch (e) {
			toast(t('achievements.count.failed'), e instanceof Error ? e.message : undefined);
		} finally {
			turning = false;
		}
	}

	/** The chosen set; every set together when none is, or once it has left the Library. */
	const current = $derived(mine.sets.find((s) => s.set.id === chosen));
	const secret = ({ set, achievement, at }: MyAchievement) =>
		achievementSets.isSecret(set.id, achievement, at !== undefined);

	/** The words a search looks through: a secret one's give nothing away. */
	function words(row: MyAchievement): string {
		const { set, achievement } = row;
		if (secret(row)) return t('achievements.hidden');
		const how = howEarned(achievement.check, {
			game: set.game,
			characters: setCharacters(set.game)
		});
		return [achievement.name, how, achievement.about].join(' ');
	}

	const shown = $derived.by(() => {
		const rows = (current ? [current] : mine.sets).flatMap((s) => s.achievements);
		const term = search.trim().toLocaleLowerCase();
		const found = rows.filter(
			(row) =>
				(status === 'all' || (status === 'earned') === (row.at !== undefined)) &&
				(!term || words(row).toLocaleLowerCase().includes(term))
		);
		return inOrder(found, order, secret, (row) => counts.of(row.set.id, row.achievement.id));
	});

	const setOptions = $derived([
		{ value: ALL, label: t('achievements.allSets') },
		...mine.sets.map(({ set }) => ({ value: set.id, label: set.name }))
	]);
	const statuses = $derived<{ value: StatusFilter; label: string }[]>([
		{ value: 'all', label: t('achievements.status.all') },
		{ value: 'earned', label: t('achievements.status.earned') },
		{ value: 'locked', label: t('achievements.status.locked') }
	]);
	const orders = $derived<{ value: AchievementOrder; label: string }[]>([
		{ value: 'set', label: t('achievements.order.set') },
		{ value: 'newest', label: t('achievements.order.newest') },
		{ value: 'nearest', label: t('achievements.order.nearest') },
		{ value: 'rarest', label: t('achievements.order.rarest') }
	]);
</script>

{#snippet entry(id: string, name: string, have: number, of: number, game?: string)}
	{@const here = (current?.set.id ?? ALL) === id}
	<li>
		<button
			type="button"
			class="entry"
			aria-current={here ? 'location' : undefined}
			onclick={() => (chosen = id)}
		>
			<span class="name">{name}</span>
			<CountBadge plain count={have} total={of} />
			{#if game}<span class="game">{game}</span>{/if}
			<span class="bar"><Meter {have} {of} /></span>
		</button>
	</li>
{/snippet}

{#snippet sets()}
	<nav aria-label={t('achievements.sets')} data-testid="achievement-sets">
		<ul class="sets">
			{@render entry(ALL, t('achievements.allSets'), mine.earned, mine.total)}
			{#each mine.sets as { set, earned, achievements } (set.id)}
				{@render entry(set.id, set.name, earned, achievements.length, gameName(set.game))}
			{/each}
		</ul>
	</nav>
	{@render unlocking()}
	{@render counting()}
{/snippet}

{#snippet unlocking()}
	<div class="unlocking" class:beside={wide.current}>
		<Select
			label={t('achievements.motion')}
			value={playerSettings.current.unlockMotion ?? 'random'}
			options={motions}
			onChange={chooseMotion}
		/>
		<IconButton icon="recordingPlay" label={t('achievements.motion.play')} onclick={playMotion} />
	</div>
{/snippet}

{#snippet counting()}
	<div class="counting" class:beside={wide.current}>
		<Toggle
			label={t('achievements.count.on')}
			description={t('achievements.count.about')}
			checked={counts.on}
			disabled={turning || !mine.loaded}
			onChange={(on) => void count(on)}
		/>
		<p>{t('achievements.share.note', { count: MIN_SHARING })}</p>
	</div>
{/snippet}

{#snippet list()}
	<div class="main">
		<header class="head">
			<h2>{current?.set.name ?? t('achievements.allSets')}</h2>
			<CountBadge
				count={current?.earned ?? mine.earned}
				total={current?.achievements.length ?? mine.total}
				testid="achievements-earned"
			/>
			{#if current}<span class="game">{gameName(current.set.game)}</span>{/if}
		</header>
		<div class="filters" class:narrow={!wide.current}>
			<SearchField
				label={t('achievements.search')}
				placeholder={t('achievements.search')}
				bind:value={search}
				shortcut
			/>
			{#if !wide.current}
				<Select
					label={t('achievements.sets')}
					hideLabel
					value={current?.set.id ?? ALL}
					options={setOptions}
					onChange={(value) => (chosen = value)}
				/>
			{/if}
			<Select
				label={t('achievements.status')}
				hideLabel
				value={status}
				options={statuses}
				onChange={(value) => (status = value)}
			/>
			<Select
				label={t('achievements.order')}
				hideLabel
				value={order}
				options={orders}
				onChange={(value) => (order = value)}
			/>
		</div>
		{#if shown.length}
			<AchievementList mine={shown} from={!current} {counts} />
		{:else}
			<NoneState icon="achievement" text={t('none.achievements')} />
		{/if}
		{#if !wide.current}{@render unlocking()}{@render counting()}{/if}
	</div>
{/snippet}

<Page title={t('achievements.title')} full fill={wide.current}>
	{#snippet actions()}
		<IconButton
			icon="publish"
			label={t('achievements.find')}
			onclick={() => openSearch('achievements')}
		/>
	{/snippet}
	{#if !mine.sets.length}
		<NoneState fill icon="achievement" text={t('none.achievements')} />
		<!-- Whoever is counted can always turn it off. -->
		{#if counts.on}{@render counting()}{/if}
	{:else if wide.current}
		<Columns template="minmax(0, 20rem) minmax(0, 1fr)" on joined start={sets}>
			{@render list()}
		</Columns>
	{:else}
		{@render list()}
	{/if}
</Page>

<style>
	.sets {
		display: grid;
		margin: 0;
		padding: var(--space-2);
		list-style: none;
	}
	.entry {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--space-1) var(--space-2);
		inline-size: 100%;
		min-block-size: var(--tap-target);
		padding: var(--space-3);
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.entry:hover,
	.entry[aria-current] {
		background: var(--surface-selected);
	}
	.entry[aria-current] {
		box-shadow: inset 0.25rem 0 0 var(--accent);
	}
	.name {
		overflow: hidden;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.game {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.entry .game,
	.bar {
		grid-column: 1 / -1;
	}
	.counting.beside {
		padding: var(--space-3) var(--space-5);
		border-top: var(--control-border);
	}
	.unlocking {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: var(--space-2);
	}
	.unlocking.beside {
		padding: var(--space-4) var(--space-5);
		border-top: var(--control-border);
	}
	.counting p {
		margin: var(--space-2) 0 0;
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.main {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
	}
	.head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--space-3);
	}
	.head h2 {
		margin: 0;
		font-size: 1.35rem;
	}
	.filters {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 12rem 14rem;
		align-items: center;
		gap: var(--space-2);
	}
	.filters.narrow {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.filters.narrow > :global(:nth-child(-n + 2)) {
		grid-column: 1 / -1;
	}
</style>
