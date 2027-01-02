<script lang="ts">
	/** The heading over one part of a table's rows (DataTable's `sections`): its name and how many. */
	let { label, count, columns }: { label: string; count: number; columns: number } = $props();
</script>

<tr>
	<th scope="rowgroup" colspan={columns}><h3>{label} <span>{count}</span></h3></th>
</tr>

<style>
	tr,
	th {
		display: block;
	}
	tr {
		padding-inline: var(--edge);
		border-bottom: 1px solid var(--row-line);
	}
	th {
		padding-block: var(--space-4) var(--space-1);
		text-align: start;
	}
	h3 {
		margin: 0;
		font-size: 1rem;
		color: var(--heading);
	}
	span {
		margin-inline-start: 0.25em;
		color: var(--on-surface-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
