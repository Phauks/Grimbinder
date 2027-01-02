<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		MAX_SHADER_CHARS,
		MAX_SHADER_WORK,
		SHADER_CALLS,
		SHADER_TYPES,
		SHADER_WORDS
	} from '#lib/core/backgrounds/shader-check.ts';
	import { shaderCheck, type ShaderSource } from '#lib/core/backgrounds/shader-layer.ts';
	import { shaderGuard } from '#lib/features/board/moving/shader-guard.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CodeArea from '#lib/ui/primitives/CodeArea.svelte';
	import type { CodePiece } from '#lib/ui/primitives/CodeLines.svelte';
	import type { ShaderProblem } from './layer-list.svelte.ts';

	/**
	 * A shader's code, with what is wrong with it or how much of the work allowed it does, always
	 * in the same place above it. The board keeps drawing the last code that worked.
	 */
	interface Props {
		shader: ShaderSource;
		problem?: ShaderProblem;
		onChange: (code: string) => void;
	}
	let { shader, problem, onChange }: Props = $props();
	const id = $props.id();

	const check = $derived(shaderCheck(shader));
	const share = $derived(check.ok ? Math.round((check.work / MAX_SHADER_WORK) * 100) : 0);
	const own = $derived(new Set(shader.settings.map((s) => s.id)));

	const kindOf = (word: string): CodePiece['kind'] => {
		if (word.startsWith('//')) return 'note';
		if (SHADER_TYPES.has(word) || SHADER_WORDS.has(word)) return 'key';
		if (SHADER_CALLS.has(word)) return 'literal';
		if (own.has(word)) return 'string';
		return /^[\d.]/.test(word) && /\d/.test(word) ? 'number' : undefined;
	};
	const pieces = (line: string): CodePiece[] =>
		line
			.split(/(\/\/.*$|\b[A-Za-z_]\w*\b|(?:\d+\.?\d*|\.\d+))/)
			.map((text) => ({ text, kind: kindOf(text) }));
</script>

<div class="shader">
	<p class="status" class:bad={problem} id="{id}-status" role="status" data-testid="shader-status">
		{#if problem}{t('background-builder.shaderProblem', {
				line: problem.line,
				problem: problem.problem
			})}
		{:else if shaderGuard.stopped(shader.code)}{t('background-builder.shaderStopped')}
		{:else}{t('background-builder.shaderWork', { share })}{/if}
	</p>
	<CodeArea
		label={t('background-builder.code')}
		value={shader.code}
		oninput={onChange}
		{pieces}
		badLine={problem?.line}
		describedBy="{id}-status"
		maxlength={MAX_SHADER_CHARS}
		testid="shader-code"
	/>
	<a href={resolve('/workshop/file-guide/[kind]', { kind: 'background' })}
		>{t('background-builder.shaderGuide')}</a
	>
</div>

<style>
	.shader {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	/* Room for two lines, so the code under it stays put. */
	.status {
		min-height: calc(2 * 1.4em);
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
		line-height: calc(1.4 * var(--line-spacing));
	}
	.status.bad {
		color: var(--accent);
	}
	a {
		display: flex;
		align-items: center;
		min-height: var(--tap-target);
	}
</style>
