<script lang="ts">
	import { CHAT_SHOWN, type ChatShown } from '#lib/core/stream/stream-chat.ts';
	import { TWITCH_PANEL_ID } from '#lib/core/twitch/open.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { mayPredict, twitch, type TwitchChoices } from './twitch-account.svelte.ts';

	/** What chat may do on the streamer's games: on Extensions, and from Your stream in a game. */
	let { inGame = false }: { inGame?: boolean } = $props();
	const choices = $derived(twitch.choices);
	const off = $derived(!twitch.login);

	const choose = (change: Partial<TwitchChoices>) =>
		twitch.choose(change, inGame).catch(() => toast(t('twitch.failed')));

	async function predict(on: boolean): Promise<void> {
		try {
			if (on && !(await mayPredict())) return void toast(t('twitch.predict.no'));
		} catch {
			return void toast(t('twitch.failed'));
		}
		await choose({ predict: on });
	}
</script>

<div class="rows">
	<Toggle
		label={t('twitch.guesses')}
		description={t('twitch.guesses.how')}
		checked={choices.guesses}
		disabled={off}
		onChange={(guesses) => choose({ guesses })}
	/>
	<SettingRow label={t('twitch.when')}>
		{#snippet control(id)}<Select
				label={t('twitch.when')}
				hideLabel
				labelledBy={id}
				value={choices.when}
				disabled={off || !choices.guesses}
				options={CHAT_SHOWN.map((value) => ({ value, label: t(`twitch.when.${value}`) }))}
				onChange={(when) => void choose({ when: when as ChatShown })}
			/>{/snippet}
	</SettingRow>
	<Toggle
		label={t('twitch.predict')}
		description={t('twitch.predict.how')}
		checked={choices.predict}
		disabled={off}
		onChange={predict}
	/>
	<Toggle
		label={t('twitch.script')}
		description={t('twitch.script.how')}
		checked={choices.script}
		disabled={off}
		onChange={(script) => choose({ script })}
	/>
	<Toggle
		label={t('twitch.marks')}
		description={t('twitch.marks.how')}
		checked={choices.marks}
		disabled={off}
		onChange={(marks) => choose({ marks })}
	/>
	{#if TWITCH_PANEL_ID}
		<Toggle
			label={t('twitch.panel')}
			description={t('twitch.panel.how')}
			checked={choices.panel}
			disabled={off}
			onChange={(panel) => choose({ panel })}
		/>
	{/if}
</div>

<style>
	.rows {
		display: grid;
		gap: var(--space-3);
	}
</style>
