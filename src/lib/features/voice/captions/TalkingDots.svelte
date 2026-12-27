<!--
	@component
	Someone's words are on their way (Trevor, 2026-12-27: "it does not show that I am talking
	before the transcript shows up"): three dots beside their name until the line comes.
-->
<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>

<style>
	.dots {
		display: inline-flex;
		gap: 0.25em;
	}
	i {
		inline-size: 0.45em;
		block-size: 0.45em;
		border-radius: 50%;
		background: currentcolor;
		animation: blink 1.2s infinite;
	}
	i:nth-child(2) {
		animation-delay: 0.2s;
	}
	i:nth-child(3) {
		animation-delay: 0.4s;
	}
	@keyframes blink {
		50% {
			opacity: 0.3;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		i {
			animation: none;
		}
	}
</style>
