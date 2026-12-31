<script lang="ts">
	import {
		reminderAhead,
		SCHEDULE_REMINDERS,
		type ScheduleReminder
	} from '#lib/core/schedule/schedule.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';

	/**
	 * How long before a scheduled game to be reminded of it (plan M171), on the game's page and on
	 * Settings > Notifications. A time already past can't be picked.
	 */
	interface Props {
		label: string;
		/** The account's reminder for this game. */
		value: ScheduleReminder;
		/** The game's start, and the time now. */
		at: number;
		now: number;
		disabled?: boolean;
		hideLabel?: boolean;
		testid?: string;
		onChange: (minutes: ScheduleReminder) => void;
	}
	let {
		label,
		value,
		at,
		now,
		disabled = false,
		hideLabel = false,
		testid,
		onChange
	}: Props = $props();
</script>

<Select
	{label}
	{hideLabel}
	{testid}
	{disabled}
	value={String(value)}
	options={SCHEDULE_REMINDERS.map((minutes) => ({
		value: String(minutes),
		label: t(`schedule.remind.min${minutes}`),
		disabled: minutes > 0 && !reminderAhead(minutes, at, now)
	}))}
	onChange={(next) => onChange(SCHEDULE_REMINDERS.find((m) => String(m) === next) ?? 0)}
/>
