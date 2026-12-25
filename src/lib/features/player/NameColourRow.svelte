<script lang="ts">
	import { NAME_COLOURS, parseNameColour } from '#lib/core/profile/name-colour.ts';
	import { joinedRoom } from '#lib/features/room/joined-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ColourSwatches from '#lib/ui/primitives/ColourSwatches.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * The colour of the player's name where people talk, in their Profile (Trevor, 2026-12-25,
	 * "A: Coloured names where people talk"): ready-made colours and any other, with the usual
	 * reset back to none. The room hears it a moment after it settles, as the device's own picker
	 * reports every colour passed over on the way.
	 */
	const saved = $derived(playerSettings.current.nameColour);
	const options = $derived(
		NAME_COLOURS.map(({ id, colour }) => ({
			value: colour,
			label: t(`player.nameColour.${id}`),
			colour
		}))
	);

	let telling: ReturnType<typeof setTimeout> | undefined;
	function pick(colour: string | undefined): void {
		playerSettings.update({ nameColour: parseNameColour(colour) });
		clearTimeout(telling);
		telling = setTimeout(() => void joinedRoom.player?.sendLook(), 300);
	}
</script>

<SettingRow
	label={t('player.nameColour')}
	layout="stacked"
	onReset={() => pick(undefined)}
	isDefault={!saved}
>
	{#snippet control()}
		<div class="name-colour" data-testid="name-colour">
			<div class="swatches">
				<ColourSwatches
					grid
					label={t('player.nameColour')}
					customLabel={t('player.nameColour.custom')}
					value={saved}
					{options}
					onChange={pick}
				/>
			</div>
		</div>
	{/snippet}
</SettingRow>

<style>
	.name-colour {
		container-type: inline-size;
	}
	/* Five to a row on a narrow screen, so each stays big enough to press; one row otherwise. */
	.swatches {
		--swatch-columns: 5;
	}
	@container (min-width: 26rem) {
		.swatches {
			--swatch-columns: 9;
		}
	}
</style>
