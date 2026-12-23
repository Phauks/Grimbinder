<script lang="ts">
	import { onMount } from 'svelte';
	import { earned, progress, type TakenPart } from '#lib/core/achievements/index.ts';
	import { loadGameRecords } from '#lib/features/history/records.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import AchievementList from './AchievementList.svelte';
	import { achievementSets } from './achievement-sets.svelte.ts';

	/**
	 * The Profile's Achievements (Trevor, 2026-12-18): one group for each set in the Library, each
	 * achievement earned (with when, and an eye to show it on this player's profile), part way
	 * ("7 of 10") or locked. Worked out from the games this device keeps a record of, each time
	 * the Profile opens; nothing earned is stored.
	 */
	let games = $state.raw<TakenPart[]>([]);
	onMount(() => {
		void loadGameRecords()
			// Games run on this device: the record is the Storyteller's, with no seat of theirs.
			.then((records) => (games = records.map((record) => ({ record }))))
			.catch(() => undefined);
	});

	const sets = $derived(
		achievementSets.list.map((set) => ({
			set,
			earned: earned(set, games),
			progress: (id: string) => {
				const achievement = set.achievements.find((a) => a.id === id);
				return achievement ? progress(set, achievement, games) : { have: 0, need: 1 };
			}
		}))
	);
	const total = $derived(sets.reduce((n, s) => n + s.earned.length, 0));
</script>

<div data-testid="profile-achievements">
	<Collapsible
		title={t('achievements.title')}
		level={3}
		storageKey="profile-achievements"
		empty={sets.length === 0}
	>
		{#snippet aside()}<CountBadge count={total} />{/snippet}
		{#each sets as { set, earned: got, progress: of } (set.id)}
			<Collapsible title={set.name} level={4} storageKey={`profile-achievements:${set.id}`}>
				{#snippet aside()}<CountBadge
						count={got.length}
						total={set.achievements.length}
					/>{/snippet}
				<AchievementList {set} mine={{ earned: got, progress: of }} />
			</Collapsible>
		{:else}
			<NoneState icon="achievement" text={t('none.achievements')} />
		{/each}
	</Collapsible>
</div>
