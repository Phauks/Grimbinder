<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import TextListField from '#lib/ui/primitives/TextListField.svelte';

	/** The players' names round the table, the first part of every secret word game's setup. */
	interface Props {
		players: string[];
	}

	let { players = $bindable() }: Props = $props();
</script>

<PageSection title={t('word-games.players')}>
	<TextListField
		label={t('word-games.players')}
		hideLabel
		values={players}
		onChange={(v) => (players = v)}
		rowLabel={(number) => t('word-games.player', { number })}
		removeLabel={(number) => t('word-games.removePlayer', { number })}
		addLabel={t('word-games.addPlayer')}
		maxlength={24}
		testid="word-game-players"
	/>
</PageSection>
