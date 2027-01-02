<script lang="ts">
	import {
		mayChangeArea,
		seesInto,
		type AreaCorner,
		type HiddenArea
	} from '#lib/core/open-table/hidden-areas.ts';
	import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
	import { roomImagePath } from '#lib/core/sync/room-images.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import AvatarFace from '#lib/ui/seating/AvatarFace.svelte';
	import HeldKinds from './HeldKinds.svelte';
	import { areaName, seersIn } from './piece-words.ts';
	import type { TableLink } from './table-link.svelte.ts';

	/**
	 * The hidden areas of the open table (plan M263; Trevor, 2027-01-02, picked "A. Covered"): a
	 * patterned cover with who sees in, and what the others can tell, over one this person doesn't
	 * see into; a dashed edge with a tab on it round one they do. TableSurface drags the tab to
	 * move it and the corners of the chosen one to size it, by `data-area` and `data-corner`.
	 */
	interface Props {
		table: TableLink;
		/** As they lie now, one that is being dragged where it is held. */
		areas: readonly HiddenArea[];
		people: readonly LobbyPerson[];
		/** This person's member id, and the room's code. */
		member: string;
		code: string | undefined;
		chosen: string | undefined;
		onkeydown: (event: KeyboardEvent, area: HiddenArea) => void;
	}
	let { table, areas, people, member, code, chosen, onkeydown }: Props = $props();

	const CORNERS: readonly AreaCorner[] = [
		[-1, -1],
		[1, -1],
		[-1, 1],
		[1, 1]
	];
	/** The same area with its words the right way up, or nearly. */
	const upright = ({ angle = 0 }: HiddenArea) => (angle > 90 ? angle - 180 : angle);
	const cornerOf = (area: HiddenArea, [across, down]: AreaCorner) =>
		(upright(area) < 0 ? [-across, -down] : [across, down]).join();
	const shown = $derived(
		areas.map((area) => ({
			area,
			sees: seesInto(area, member, table.seating),
			seers: seersIn(area, people, table.seating),
			told: table.areas[area.id],
			may: mayChangeArea(
				area,
				member,
				people.map(({ id }) => id),
				table.seating
			)
		}))
	);
</script>

{#each shown as { area, sees, seers, told, may } (area.id)}
	{@const name = areaName(seers, member, people.length)}
	<div
		class="area"
		data-sees={sees || undefined}
		data-chosen={chosen === area.id || undefined}
		style:left="calc({area.x} * var(--unit))"
		style:top="calc({area.y} * var(--unit))"
		style:width="calc({area.width} * var(--unit))"
		style:height="calc({area.height} * var(--unit))"
		style:rotate="{upright(area)}deg"
		data-testid="hidden-area"
	>
		<button
			type="button"
			class={sees ? 'tab' : 'cover'}
			data-area={area.id}
			data-held={(may && (sees || chosen === area.id)) || undefined}
			aria-pressed={chosen === area.id}
			aria-label={t(told ? 'open-table.areaOf.count' : 'open-table.areaOf', {
				name,
				count: told?.count ?? 0
			})}
			onkeydown={(event) => may && onkeydown(event, area)}
		>
			{#if sees}<Icon name="hide" /><span>{name}</span>
			{:else}<span class="who" style:rotate="{-upright(area)}deg">
					{#if seers.length === 1}{@const [{ avatar, picture, name }] = seers}<span class="face"
							><AvatarFace
								avatar={avatar ?? 'initials'}
								{name}
								picture={picture && code ? roomImagePath(code, picture) : undefined}
							/></span
						>{/if}
					<span class="name"
						><Icon name="hide" /><span>{name}</span>{#if told && !told.kinds?.length}<CountBadge
								count={told.count}
							/>{/if}</span
					>
					{#if told?.kinds?.length}<HeldKinds kinds={told.kinds} />{/if}
				</span>{/if}
		</button>
		{#if chosen === area.id && may}{#each CORNERS as corner (corner)}<span
					class="corner"
					data-corner={cornerOf(area, corner)}
					data-area={area.id}
					style:left="{(corner[0] + 1) * 50}%"
					style:top="{(corner[1] + 1) * 50}%"
				></span>{/each}{/if}
	</div>
{/each}

<style>
	.area {
		position: absolute;
		box-sizing: border-box;
		translate: -50% -50%;
		border-radius: calc(1.5 * var(--unit));
		pointer-events: none;
	}
	.area[data-sees] {
		border: calc(0.2 * var(--u)) dashed color-mix(in srgb, var(--accent) 65%, transparent);
	}
	button {
		min-width: 0;
		min-height: 0;
		border: 0;
		color: var(--on-surface);
		font: inherit;
		pointer-events: auto;
	}
	.cover {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		padding: 0;
		overflow: hidden;
		container-type: size;
		border-radius: inherit;
		background: var(--area-cover);
		box-shadow: var(--button-ring), var(--piece-shadow);
		cursor: pointer;
	}
	.who {
		display: grid;
		justify-items: center;
		gap: 0.35em;
		max-width: 100cqmax;
		font-size: clamp(0.6rem, 13cqmin, 1.4rem);
		--kind-height: clamp(1rem, 26cqmin, 4rem);
	}
	.face {
		width: 32cqmin;
		aspect-ratio: 1;
		border-radius: 50%;
		background: var(--surface);
		container-type: size;
	}
	/* Too small for all of it: the name says whose it is. */
	@container (height < 5rem) or (width < 5rem) {
		.face {
			display: none;
		}
	}
	.name {
		display: flex;
		align-items: center;
		gap: 0.4em;
		max-width: 100%;
		font-weight: 600;
	}
	.name > span:not(:last-child),
	.name > :global(svg) {
		flex: none;
	}
	.tab {
		position: absolute;
		bottom: 100%;
		left: calc(1.5 * var(--unit));
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-sm) var(--radius-sm) 0 0;
		background: color-mix(in srgb, var(--accent) 22%, var(--surface));
		font-size: 0.9rem;
		white-space: nowrap;
		cursor: grab;
	}
	/* As large as a finger, without covering what is next to it. */
	.tab::after,
	.corner::after {
		position: absolute;
		top: 50%;
		left: 50%;
		width: max(100%, var(--tap-target));
		height: var(--tap-target);
		translate: -50% -50%;
		content: '';
	}
	[data-chosen] .tab {
		background: var(--accent);
		color: var(--on-accent);
	}
	/* Over the areas beside it, so its corners can be reached. */
	.area[data-chosen] {
		z-index: var(--z-above);
		border: calc(0.3 * var(--u)) solid var(--accent);
	}
	.corner {
		position: absolute;
		width: 1rem;
		height: 1rem;
		translate: -50% -50%;
		border-radius: 50%;
		background: var(--accent);
		box-shadow: 0 0 0 calc(0.3 * var(--u)) var(--surface);
		pointer-events: auto;
		cursor: grab;
	}
</style>
