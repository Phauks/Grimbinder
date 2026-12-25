<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { callSettings } from '../call-settings.svelte.ts';

	/**
	 * Whether the others' devices may write down this person's voice, wherever it is asked: the
	 * call's set-up and the list of who is captioned (WhoCaptioned).
	 */
	interface Props {
		/** The room keeps what was heard, which the words under the switch then say. */
		kept: boolean;
	}
	let { kept }: Props = $props();
</script>

<Toggle
	label={t('voice.setup.captionMe')}
	description={t(kept ? 'voice.setup.captionMeKept' : 'voice.setup.captionMeHint')}
	checked={callSettings.current.captionMe}
	onChange={(captionMe) => callSettings.update({ captionMe })}
/>
