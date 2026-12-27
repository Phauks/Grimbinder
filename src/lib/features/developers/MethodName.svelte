<script lang="ts">
	import type { ApiCall } from '#lib/core/api-guide/index.ts';

	/** A call's method, in its own colour: reading apart from changing. */
	interface Props {
		method: ApiCall['method'];
	}
	let { method }: Props = $props();
</script>

<code class="method" data-method={method}>{method}</code>

<style>
	.method {
		flex: none;
		min-width: 3.2em;
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--code-string);
	}
	.method[data-method='POST'] {
		color: var(--code-number);
	}
	.method[data-method='PUT'],
	.method[data-method='PATCH'] {
		color: var(--code-key);
	}
</style>
