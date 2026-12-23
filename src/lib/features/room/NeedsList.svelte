<script lang="ts">
	import { resolve } from '$app/paths';
	import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
	import { kindIcon } from '#lib/features/workshop/workshop-text.ts';
	import { libraryVersion } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	/**
	 * The Workshop items a room's game uses (core/sync/room-needs.ts), each at the version it
	 * plays, with whether this device's Library has it: the rows of a Workshop item's Needs.
	 */
	let { needs }: { needs: readonly RoomNeed[] } = $props();
</script>

{#if needs.length === 0}
	<NoneState icon="library" text={t('none.items')} />
{:else}
	<ul class="rows" data-testid="room-needs">
		{#each needs as need (need.id)}
			{@const have = libraryVersion(need.id)}
			<ItemRow
				icon={kindIcon(need.kind)}
				name={need.name}
				line={[
					t(`workshop.kind.${need.kind}`),
					need.author,
					t('room.needs.version', { version: need.version })
				]
					.filter(Boolean)
					.join(' · ')}
				href={resolve('/workshop/[id]', { id: need.id })}
				have={have !== undefined}
			>
				{#snippet state()}
					{#if have === need.version}
						<Icon name="check" />{t('room.needs.have')}
					{:else if have !== undefined}
						<Icon name="check" />{t('room.needs.haveOther', { version: have })}
					{:else if need.kind === 'art-pack'}
						{t('room.needs.offered')}
					{:else if need.kind === 'sound-pack'}
						{t('room.needs.plays')}
					{:else}
						{t('room.needs.missing')}
					{/if}
				{/snippet}
			</ItemRow>
		{/each}
	</ul>
{/if}

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
