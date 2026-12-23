<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { callSettings, type NoiseRemoval } from './call-settings.svelte.ts';
	import { strongHere } from './voice-cleaner.ts';

	/**
	 * Noise removal, under Check microphone (Trevor, 2026-12-22, as mocked). Strong is tried as it
	 * is picked: a device that can't run it goes back to the browser's own, and says why there.
	 */
	interface Props {
		/** Another was picked: the microphone opens again with it. */
		onChange: () => void;
	}
	let { onChange }: Props = $props();

	let cant = $state(false);
	const options = $derived([
		{
			value: 'strong',
			label: t('voice.noise.strong'),
			description: t(cant ? 'voice.noise.strongNot' : 'voice.noise.strongHint'),
			disabled: cant
		},
		{
			value: 'standard',
			label: t('voice.noise.standard'),
			description: t('voice.noise.standardHint')
		},
		{ value: 'off', label: t('voice.noise.off'), description: t('voice.noise.offHint') }
	]);

	async function pick(noise: string): Promise<void> {
		callSettings.update({ noise: noise as NoiseRemoval });
		if (noise === 'strong' && !(await strongHere())) {
			cant = true;
			callSettings.update({ noise: 'standard' });
		}
		onChange();
	}
</script>

<Select
	label={t('voice.noise.title')}
	value={callSettings.current.noise}
	{options}
	onChange={(noise) => void pick(noise)}
	testid="call-noise"
/>
