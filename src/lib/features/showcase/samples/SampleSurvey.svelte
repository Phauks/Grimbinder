<script lang="ts">
	import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
	import { liveSurvey } from '#lib/core/surveys/survey.ts';
	import { readySurvey } from '#lib/features/surveys/survey-draft.ts';
	import SurveyCard from '#lib/features/surveys/SurveyCard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** A survey to try on the Features page: the real card, whose answers go nowhere. */
	const survey = liveSurvey(
		'sample',
		{
			...readySurvey('first-game', Date.now()),
			gives: [{ kind: 'mark', word: t('surveys.ready.mark'), length: null }]
		},
		0
	);
	let ended = $state(false);
	/** Closed, it starts again, so there is always one to see. */
	let run = $state(0);
</script>

{#key run}
	<SurveyCard
		{survey}
		signedIn
		shownMark={playerSettings.current.showMark}
		gift={ended
			? {
					state: 'got',
					gift: { rewards: survey.gives, results: [{ state: 'done', until: null }] }
				}
			: undefined}
		onEnd={() => (ended = true)}
		onClose={() => {
			ended = false;
			run++;
		}}
	/>
{/key}
