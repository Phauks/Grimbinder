<!--
	What is behind every page (Trevor, 2026-12-31, picked "Ember glow"): four soft lights, in the
	theme's own glow colour and its neighbours (`--ember-*`), drifting slowly over the theme's
	surface, and still while animations are off. A game's board has its own background instead. The
	root layout draws it once while any `Page` is open (page-glow.svelte.ts), so going from page to
	page never starts it again.
-->
<div class="page-glow" aria-hidden="true" data-testid="page-glow">
	<i class="drift"></i>
	<i class="drift back"></i>
</div>

<style>
	/* Where the page's own backdrop is (base.css), and over it. */
	.page-glow {
		position: fixed;
		inset: calc(-1 * env(safe-area-inset-top)) calc(-1 * env(safe-area-inset-right))
			calc(-1 * env(safe-area-inset-bottom)) calc(-1 * env(safe-area-inset-left));
		z-index: var(--z-backdrop);
		overflow: hidden;
		background: var(--surface);
		pointer-events: none;
	}
	/* Fades out at the top and bottom, as the backdrop does, where a phone's own bars are. */
	.page-glow::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--backdrop-edges);
	}
	/*
	 * Each layer is painted once and moved whole, so only the graphics card has work to do. It
	 * moves in small steps, about 12 a second: too small to see in light this soft, and most
	 * screen updates then have nothing to draw. steps() counts between one keyframe and the next.
	 */
	.drift {
		position: absolute;
		inset: -20%;
		background:
			radial-gradient(46vmax 34vmax at 42% 32%, var(--ember-red), transparent),
			radial-gradient(38vmax 30vmax at 72% 70%, var(--ember-amber), transparent);
		animation: drift 72s steps(288) infinite;
	}
	.back {
		background:
			radial-gradient(42vmax 34vmax at 26% 72%, var(--ember-plum), transparent),
			radial-gradient(34vmax 26vmax at 70% 28%, var(--ember-rust), transparent);
		animation: drift-back 94s steps(376) infinite;
	}
	:global(:root[data-motion-off]) .drift {
		animation: none;
	}
	@keyframes drift {
		0%,
		100% {
			transform: translate(-8%, -4%) scale(1);
		}
		33.333% {
			transform: translate(8%, -5%) scale(1.08);
		}
		66.667% {
			transform: translate(3%, 7%) scale(1.14);
		}
	}
	@keyframes drift-back {
		0%,
		100% {
			transform: translate(7%, 6%) scale(1.1);
		}
		33.333% {
			transform: translate(-8%, 4%) scale(1);
		}
		66.667% {
			transform: translate(-2%, -7%) scale(1.06);
		}
	}
	@media print {
		.page-glow {
			display: none;
		}
	}
</style>
