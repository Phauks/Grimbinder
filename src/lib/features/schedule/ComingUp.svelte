<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type { ScheduleSummary } from '#lib/core/schedule/schedule.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AnswerSelect from './AnswerSelect.svelte';
	import ClashConfirm from './ClashConfirm.svelte';
	import { RowAnswers } from './row-answers.svelte.ts';
	import { groupScheduled, myScheduled } from './schedule-api.ts';
	import ScheduleNew from './ScheduleNew.svelte';
	import { rowText, whenText } from './schedule-text.ts';

	/**
	 * Coming up (plan M117): games scheduled ahead, soonest first, each opening its own page,
	 * with your answer, or Open for its host, and + Schedule. `mine` is the games this account
	 * posted, hosts or has answered (Home); a group's code, that group's. Join game lists them
	 * with the public ones in its Find a game (FindGames).
	 */
	let { list }: { list: 'mine' | { group: string } } = $props();

	/** Which list it is, as one value, so a group refreshed with the same code reads nothing again. */
	const key = $derived(typeof list === 'string' ? list : `group:${list.group}`);

	let games = $state<ScheduleSummary[]>();
	/** Your own games, for warning of a clash in a list of other people's (plan M242). */
	let mine = $state<ScheduleSummary[]>([]);
	let scheduling = $state<ScheduleNew>();

	async function read() {
		try {
			if (account.status !== 'signed-in') games = [];
			else if (list === 'mine') games = await myScheduled();
			else games = await groupScheduled(list.group);
		} catch {
			games ??= [];
		}
		if (list !== 'mine')
			mine = account.status === 'signed-in' ? await myScheduled().catch(() => mine) : [];
	}

	const answers = new RowAnswers({ own: () => (list === 'mine' ? (games ?? []) : mine), read });

	// On showing, and again on signing in or out, which changes what is shown.
	$effect(() => {
		void account.status;
		void key;
		untrack(() => void answers.load());
	});

	const page = (id: string) => resolve('/scheduled/[id]', { id });
	const shownIn = $derived(list === 'mine' ? undefined : list.group);
</script>

{#snippet label(game: ScheduleSummary)}
	{@const clash = answers.clash(game)}
	<span class="when">{whenText(game.at)}</span>
	<!-- The mark goes by the name: the time would be cut short on a phone. -->
	<span class="title">
		{#if clash}
			<span class="clash" data-testid="schedule-clash">
				<Icon name="warning" label={t('schedule.clash.mark', { name: clash.name })} />
			</span>
		{/if}
		<a href={page(game.id)}>{game.name}</a>
	</span>
	<span class="from">
		<!-- First, so a long host name never cuts it off. -->
		{#if game.friends}
			<span class="friends">{t('schedule.friends', { count: game.friends })} ·</span>
		{/if}
		{rowText(game)}
	</span>
{/snippet}

{#snippet actions(game: ScheduleSummary)}<AnswerSelect {game} {answers} />{/snippet}

<PageSection title={t('schedule.comingUp')} count={games?.length}>
	{#snippet aside()}
		<Button
			variant="quiet"
			icon="add"
			onclick={() => void scheduling?.start()}
			disabled={account.status === 'checking'}
			data-testid="schedule-game">{t('schedule.schedule')}</Button
		>
	{/snippet}
	{#if games?.length}
		<FriendRows
			items={games}
			key={(game) => game.id}
			testid="coming-up"
			none={{ icon: 'timer', text: t('none.games') }}
			person={(game) => game.host}
			{label}
			{actions}
		/>
	{:else}
		<NoneState icon="timer" text={t('none.games')} />
	{/if}
</PageSection>

<ClashConfirm
	bind:open={answers.askingOpen}
	clash={answers.asking?.clash}
	onConfirm={answers.goAnyway}
/>
<ScheduleNew bind:this={scheduling} {shownIn} />

<style>
	.when,
	.title,
	.from {
		display: block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.when {
		color: var(--heading);
		font-size: 0.85rem;
		font-weight: 600;
	}
	.clash {
		color: var(--danger);
	}
	.friends {
		color: var(--heading);
	}
	.title {
		display: flex;
		/* The link is a finger tall, its name at the top. */
		align-items: flex-start;
		gap: var(--space-1);
	}
	.title a {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		color: inherit;
		text-decoration: none;
	}
	.from {
		color: var(--on-surface-muted);
		font-weight: var(--text-weight);
		font-size: 0.85rem;
	}
</style>
