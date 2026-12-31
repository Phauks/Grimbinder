import { registerSettingsSection } from '#lib/features/settings/registry.ts';
import NotificationsSection from './NotificationsSection.svelte';

// Every notification in one section (Trevor, 2026-12-28), after Sound.
registerSettingsSection({
	id: 'notifications',
	label: { key: 'notifications.title' },
	icon: 'alerts',
	component: NotificationsSection,
	order: 36.2
});
