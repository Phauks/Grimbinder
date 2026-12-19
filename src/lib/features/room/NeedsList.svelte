<script lang="ts">
	import { resolve } from '$app/paths';
	import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
	import { KIND_ICON } from '#lib/features/workshop/workshop-text.ts';
	import { libraryVersion } from '#lib/features/workshop/workshop-library.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';

	/**
	 * The Workshop items a room's game uses (core/sync/room-needs.ts), each at the version it
	 * plays, with whether this device's Library has it: the rows of a Workshop item's Needs.
	 */
	let { needs }: { needs: readonly RoomNeed[] } = $props();
</script>

{#if needs.length === 0}
	<NoneState />
{:else}
	<ul class="rows" data-testid="room-needs">
		{#each needs as need (need.id)}
			{@const have = libraryVersion(need.id)}
			<li class="row">
				<span class="icon"><Icon name={KIND_ICON[need.kind]} /></span>
				<a class="what" href={resolve('/workshop/[id]', { id: need.id })}>
					<span class="name">{need.name}</span>
					<span class="muted"
						>{[
							t(`workshop.kind.${need.kind}`),
							need.author,
							t('room.needs.version', { version: need.version })
						]
							.filter(Boolean)
							.join(' · ')}</span
					>
				</a>
				<span class="state" class:have={have !== undefined}>
					{#if have === need.version}
						<Icon name="check" />{t('room.needs.have')}
					{:else if have !== undefined}
						<Icon name="check" />{t('room.needs.haveOther', { version: have })}
					{:else if need.kind === 'art-pack'}
						{t('room.needs.offered')}
					{:else}
						{t('room.needs.missing')}
					{/if}
				</span>
			</li>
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
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.icon {
		font-size: 1.4em;
		color: var(--heading);
	}
	.what {
		color: inherit;
		text-decoration: none;
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		color: var(--on-surface-muted);
		font-size: 0.9em;
		white-space: nowrap;
	}
	.state.have {
		color: var(--on-surface);
	}
</style>
