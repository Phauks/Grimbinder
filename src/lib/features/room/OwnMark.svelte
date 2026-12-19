<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';

	/**
	 * A listed game that uses the Storyteller's own files, not on the Workshop (Trevor,
	 * 2026-12-18: "mark them in the lobby with a special format"): dashed like those files' rows.
	 */
</script>

<span class="own" title={t('room.own.markTitle')} data-testid="own-files-mark"
	><Icon name="folder" />{t('room.own.mark')}</span
>

<style>
	.own {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.05em 0.55em;
		border: 0.1em dashed var(--heading);
		border-radius: var(--radius-full);
		color: var(--heading);
		font-family: var(--font-body);
		font-size: 0.75rem;
		letter-spacing: 0.02em;
		white-space: nowrap;
		vertical-align: middle;
		flex: none;
	}
</style>
