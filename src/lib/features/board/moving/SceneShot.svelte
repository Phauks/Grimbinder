<script lang="ts">
	// Hands over a small picture of the scene each time it is drawn (LayerThumbs.svelte). It is
	// taken in the frame that drew it, as a canvas is only sure to hold its picture until then.
	import { useTask, useThrelte } from '@threlte/core';

	let { onshot }: { onshot: (url: string) => void } = $props();
	const { renderer, renderStage, autoRenderTask } = useThrelte();

	useTask(() => onshot(renderer.domElement.toDataURL('image/webp', 0.85)), {
		stage: renderStage,
		after: autoRenderTask,
		autoInvalidate: false
	});
</script>
