<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SettingSelect from '#lib/ui/settings/SettingSelect.svelte';
	import type { Campaign } from './campaigns.ts';

	/** A campaign mode's first settings on New game: a new campaign or one going on, and which of its saved scripts to play. */
	interface Props {
		/** The mode's campaigns still going on; the choice shows only when there is one. */
		ongoing: readonly Campaign[];
		/** The chosen campaign's id, or 'new'. */
		campaignId: string;
		/** The mode's name, for a campaign whose script has none. */
		modeName: string;
		/** The saved scripts of the campaign carried on; none for a new one. */
		versions?: { value: string; label: string }[];
		version: string;
		onVersion: (version: string) => void;
	}

	let {
		ongoing,
		campaignId = $bindable(),
		modeName,
		versions,
		version,
		onVersion
	}: Props = $props();
</script>

{#if ongoing.length > 0}
	<SettingSelect
		label={t('modes.campaign.choose')}
		description={t('modes.campaign.chooseHint')}
		value={campaignId}
		options={[
			{ value: 'new', label: t('modes.campaign.new') },
			...ongoing.map((c) => ({
				value: c.campaignId,
				label: t('modes.campaign.ongoing', {
					name: c.games[0]?.script?.meta?.name ?? modeName,
					date: new Date(c.createdAt).toLocaleDateString()
				}),
				description: t('library.campaignVersions', { count: c.games.length })
			}))
		]}
		onChange={(v) => (campaignId = v)}
	/>
{/if}
{#if versions}
	<SettingSelect
		label={t('modes.campaign.version')}
		value={version}
		options={versions}
		onChange={onVersion}
	/>
{/if}
