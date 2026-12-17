<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import { CAMERA_VIEWS, callSettings, type CameraView } from './call-settings.svelte.ts';

	/**
	 * Where this device shows the call's faces (Trevor, 2026-12-17: "We need options, alternative
	 * views, so that it could be on the board, or on the side"): one choice per view, each its own
	 * layout fed the same faces, so a new view is one more entry. Remembered on this device.
	 */
	const ICON = { seats: 'players', beside: 'preview' } as const satisfies Record<
		CameraView,
		string
	>;
	const items = $derived(
		CAMERA_VIEWS.map((view) => ({
			value: view,
			label: t(`voice.call.view.${view}`),
			icon: view === callSettings.current.view ? ('check' as const) : ICON[view],
			onSelect: () => callSettings.update({ view })
		}))
	);
</script>

<Menu
	label={t('voice.call.views')}
	icon="cameraView"
	{items}
	triggerAttrs={{ 'data-testid': 'call-views' }}
/>
