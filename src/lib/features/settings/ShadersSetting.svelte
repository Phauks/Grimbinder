<script lang="ts">
	import { shaderGuard } from '#lib/features/board/moving/shader-guard.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';

	/**
	 * Whether backgrounds draw the shaders people wrote for them (M201), beside Animations. No
	 * check can promise that every device copes with every shader, so each person can turn them off.
	 */
</script>

<SettingToggle
	label={t('settings.shaders')}
	description={t('settings.shadersBody')}
	checked={preferences.current.shaders}
	onChange={(shaders) => {
		if (shaders) shaderGuard.retry();
		preferences.update({ shaders });
	}}
	testid="shaders-setting"
/>
