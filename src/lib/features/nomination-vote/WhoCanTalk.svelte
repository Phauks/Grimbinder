<script lang="ts">
	import {
		TALK_CHOICES,
		TALK_PARTS,
		type NominationTalk,
		type TalkChoice,
		type TalkPart
	} from '#lib/core/sync/nomination-talk.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';

	/**
	 * Who can talk in each part of a nomination, for the whole room (Trevor's pick, 2026-12-23:
	 * "B: Accusation, defence and vote apart"): everyone, unless the Storyteller says otherwise.
	 */
	interface Props {
		talk: NominationTalk | undefined;
		/** Kept in place, off: no voice, no nominations on players' devices, or not this one's to set. */
		disabled?: boolean;
		onChange: (part: TalkPart, choice: TalkChoice | undefined) => void;
	}
	let { talk, disabled = false, onChange }: Props = $props();
	const EVERYONE = 'everyone';
	const optionsOf = (part: TalkPart) =>
		[EVERYONE, ...TALK_CHOICES[part]].map((value) => ({
			value,
			label: t(`nomination-vote.talk.choice.${value as TalkChoice | typeof EVERYONE}`)
		}));
</script>

<fieldset class="who" data-testid="who-can-talk">
	<legend>{t('nomination-vote.talk.title')}</legend>
	{#each TALK_PARTS as part (part)}
		<Select
			label={t(`nomination-vote.talk.part.${part}`)}
			value={talk?.[part] ?? EVERYONE}
			options={optionsOf(part)}
			{disabled}
			onChange={(choice) =>
				onChange(part, choice === EVERYONE ? undefined : (choice as TalkChoice))}
		/>
	{/each}
	<p>{t('nomination-vote.talk.help')}</p>
</fieldset>

<style>
	.who {
		display: grid;
		gap: var(--space-3);
		min-inline-size: 0;
		margin: var(--space-2) 0 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		margin-block-end: var(--space-2);
		font-weight: 700;
	}
	p {
		margin: 0;
		font-size: 0.875rem;
		color: var(--on-surface-muted);
	}
</style>
