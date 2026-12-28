<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CreditRows from './CreditRows.svelte';
	import CreditsSubPage from './CreditsSubPage.svelte';
</script>

<CreditsSubPage title={t('shell.creditsVoice')}>
	<CreditRows
		rows={[
			{
				icon: 'sound',
				name: t('shell.voiceCredit'),
				line: t('shell.voiceCredit.by'),
				href: 'https://huggingface.co/hexgrad/Kokoro-82M'
			},
			{
				icon: 'mic',
				name: t('shell.noiseCredit'),
				line: t('shell.noiseCredit.by'),
				href: 'https://github.com/Xiaobin-Rong/gtcrn'
			},
			{
				icon: 'transcript',
				name: t('shell.captionsCredit'),
				line: t('shell.captionsCredit.by'),
				href: 'https://github.com/moonshine-ai/moonshine'
			},
			{
				icon: 'camera',
				name: t('shell.blurCredit'),
				line: t('shell.blurCredit.by'),
				href: 'https://github.com/google-ai-edge/mediapipe'
			}
		]}
	/>
</CreditsSubPage>
