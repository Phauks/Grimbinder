<script lang="ts">
	import type { DataPack } from '#lib/core/word-games/data-pack.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';

	/** What a data pack holds: each list and kind of question by name, with how many it has. */
	let { pack }: { pack: DataPack } = $props();

	const sections = $derived(
		[
			{
				title: 'word-games.packWords' as const,
				rows: (pack.words ?? []).map(({ id, name, words }) => ({ id, name, count: words.length }))
			},
			{
				title: 'word-games.packQuestions' as const,
				rows: (pack.questions ?? []).map(({ id, name, questions }) => ({
					id,
					name,
					count: questions.length
				}))
			}
		].filter((section) => section.rows.length)
	);
</script>

<div data-testid="data-pack-contents">
	{#each sections as section (section.title)}
		<SettingHeading title={t(section.title)} />
		<ul>
			{#each section.rows as row (row.id)}
				<li>
					<span>{row.name}</span>
					<CountBadge count={row.count} />
				</li>
			{/each}
		</ul>
	{/each}
</div>

<style>
	ul {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		justify-content: space-between;
		gap: calc(var(--u) * 2);
		padding-block: var(--u);
	}
</style>
