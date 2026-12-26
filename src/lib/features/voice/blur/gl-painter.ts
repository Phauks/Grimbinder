/**
 * The blur on a device with a graphics chip. Each picture goes through four steps: the model's
 * coarse outline is snapped to the edges in the picture (a joint bilateral filter), the picture
 * is shrunk with the person left out, that is blurred, and the sharp person is laid over it.
 * Leaving them out of the blur is what stops their colours glowing round their outline.
 * Without a mask the whole picture comes out blurred.
 */
import { EDGE, SHRINK } from './pace.ts';
import type { Painter } from './painter.ts';

/** A triangle over the whole target, without any buffer. */
const VERTEX = `#version 300 es
out vec2 uv;
void main() {
	uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
	gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision mediump float;
in vec2 uv;
out vec4 colour;
`;

/**
 * Red: how opaque the person is, each pixel taking the model's word mostly from the places near
 * it that look like it. Green: how much the pixel counts as background, nothing for those next
 * to the person.
 */
const REFINE = `${HEAD}
uniform sampler2D picture, found;
void main() {
	vec2 texel = 1.0 / vec2(textureSize(found, 0));
	vec3 here = texture(picture, uv).rgb;
	float sum = 0.0, weights = 0.0, near = 0.0;
	for (int y = -2; y <= 2; y++)
		for (int x = -2; x <= 2; x++) {
			vec2 step = vec2(x, y);
			vec2 at = uv + step * texel * 2.0;
			float sure = texture(found, at).r;
			vec3 other = texture(picture, at).rgb - here;
			float weight = exp(-dot(step, step) / 4.5 - dot(other, other) / 0.02);
			sum += sure * weight;
			weights += weight;
			if (abs(x) < 2 && abs(y) < 2) near = max(near, sure);
		}
	colour = vec4(smoothstep(${EDGE.from.toFixed(2)}, ${EDGE.to.toFixed(2)}, sum / weights),
		1.0 - smoothstep(0.1, 0.6, near), 0.0, 1.0);
}`;

/**
 * The picture, smaller, each pixel weighted by how much it is background. The person keeps a
 * little weight, so a place with no background near it still has a (soft) colour.
 */
const SHRUNK = `${HEAD}
uniform sampler2D picture, matte;
void main() {
	vec2 texel = 1.0 / vec2(textureSize(picture, 0));
	vec3 sum = texture(picture, uv + texel * vec2(-1, -1)).rgb
		+ texture(picture, uv + texel * vec2(1, -1)).rgb
		+ texture(picture, uv + texel * vec2(-1, 1)).rgb
		+ texture(picture, uv + texel * vec2(1, 1)).rgb;
	float weight = max(texture(matte, uv).g, 0.03);
	colour = vec4(sum * 0.25 * weight, weight);
}`;

/** One direction of a Gaussian blur. */
const BLUR = `${HEAD}
uniform sampler2D picture;
uniform vec2 along;
uniform float spread;
void main() {
	vec4 sum = vec4(0.0);
	float weights = 0.0;
	for (int i = -6; i <= 6; i++) {
		float at = float(i) * spread / 3.0;
		float weight = exp(-at * at / (2.0 * spread * spread));
		sum += texture(picture, uv + along * at) * weight;
		weights += weight;
	}
	colour = sum / weights;
}`;

/** The person over the blur; turned over, as a canvas is drawn from the bottom. */
const MIX = `${HEAD}
uniform sampler2D picture, matte, behind;
void main() {
	vec2 at = vec2(uv.x, 1.0 - uv.y);
	vec4 soft = texture(behind, at);
	colour = vec4(mix(soft.rgb / max(soft.a, 0.001), texture(picture, at).rgb, texture(matte, at).r), 1.0);
}`;

type Target = { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number };

interface Kit {
	refine: WebGLProgram;
	shrunk: WebGLProgram;
	blur: WebGLProgram;
	mix: WebGLProgram;
	picture: WebGLTexture;
	found: WebGLTexture;
	matte: Target;
	across: Target;
	behind: Target;
}

export class GlPainter implements Painter {
	readonly canvas: HTMLCanvasElement;
	readonly #gl: WebGL2RenderingContext;
	#kit: Kit;
	#masked = false;

	/** A painter, if this device has a graphics chip that can run it. */
	static create(): GlPainter | undefined {
		const canvas = document.createElement('canvas');
		const gl = canvas.getContext('webgl2', {
			// A graphics chip drawn in software is slower than the 2D canvas.
			failIfMajorPerformanceCaveat: true,
			alpha: false,
			antialias: false,
			depth: false
		});
		if (!gl) return;
		try {
			return new GlPainter(canvas, gl);
		} catch (error) {
			console.warn('background blur', error);
		}
	}

	private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
		this.canvas = canvas;
		this.#gl = gl;
		this.#kit = this.#build();
		// A lost chip leaves the last (blurred) picture until it is back.
		canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
		canvas.addEventListener('webglcontextrestored', () => {
			this.#kit = this.#build();
			this.#masked = false;
			this.#allocate();
		});
	}

	resize(width: number, height: number): void {
		if (this.canvas.width === width && this.canvas.height === height) return;
		this.canvas.width = width;
		this.canvas.height = height;
		this.#allocate();
	}

	mask(mask: ImageData | undefined): void {
		this.#masked = !!mask;
		if (!mask) return;
		const gl = this.#gl;
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.#kit.found);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
	}

	draw(video: HTMLVideoElement): void {
		const gl = this.#gl;
		const { refine, shrunk, blur, mix, picture, found, matte, across, behind } = this.#kit;
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, picture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

		if (this.#masked) this.#pass(refine, matte, { picture, found });
		else {
			// No person: nothing opaque, all of it background.
			gl.bindFramebuffer(gl.FRAMEBUFFER, matte.buffer);
			gl.clearColor(0, 1, 0, 1);
			gl.clear(gl.COLOR_BUFFER_BIT);
		}
		this.#pass(shrunk, behind, { picture, matte: matte.texture });
		// The same softness as the 2D canvas's blur, whatever the picture's size.
		const spread = Math.max(1, behind.width / 60);
		gl.useProgram(blur);
		gl.uniform1f(gl.getUniformLocation(blur, 'spread'), spread);
		gl.uniform2f(gl.getUniformLocation(blur, 'along'), 1 / behind.width, 0);
		this.#pass(blur, across, { picture: behind.texture });
		gl.uniform2f(gl.getUniformLocation(blur, 'along'), 0, 1 / behind.height);
		this.#pass(blur, behind, { picture: across.texture });
		this.#pass(mix, undefined, { picture, matte: matte.texture, behind: behind.texture });
	}

	close(): void {
		this.#gl.getExtension('WEBGL_lose_context')?.loseContext();
	}

	/** Runs `program` over `into`, or the canvas, with each named texture to read. */
	#pass(
		program: WebGLProgram,
		into: Target | undefined,
		reads: Record<string, WebGLTexture>
	): void {
		const gl = this.#gl;
		gl.useProgram(program);
		gl.bindFramebuffer(gl.FRAMEBUFFER, into?.buffer ?? null);
		gl.viewport(0, 0, into?.width ?? this.canvas.width, into?.height ?? this.canvas.height);
		Object.entries(reads).forEach(([name, texture], unit) => {
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, texture);
			gl.uniform1i(gl.getUniformLocation(program, name), unit);
		});
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	#build(): Kit {
		const target = (): Target => ({
			texture: this.#texture(),
			buffer: this.#gl.createFramebuffer(),
			width: 1,
			height: 1
		});
		return {
			refine: this.#program(REFINE),
			shrunk: this.#program(SHRUNK),
			blur: this.#program(BLUR),
			mix: this.#program(MIX),
			picture: this.#texture(),
			found: this.#texture(),
			matte: target(),
			across: target(),
			behind: target()
		};
	}

	/** Gives the targets their size: the outline at half the picture's, the blur far smaller. */
	#allocate(): void {
		const gl = this.#gl;
		const { matte, across, behind } = this.#kit;
		for (const [target, shrink] of [
			[matte, 2],
			[across, SHRINK],
			[behind, SHRINK]
		] as const) {
			target.width = Math.max(1, Math.round(this.canvas.width / shrink));
			target.height = Math.max(1, Math.round(this.canvas.height / shrink));
			gl.activeTexture(gl.TEXTURE0);
			gl.bindTexture(gl.TEXTURE_2D, target.texture);
			// prettier-ignore
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, target.width, target.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
			gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
			gl.framebufferTexture2D(
				gl.FRAMEBUFFER,
				gl.COLOR_ATTACHMENT0,
				gl.TEXTURE_2D,
				target.texture,
				0
			);
		}
	}

	#texture(): WebGLTexture {
		const gl = this.#gl;
		const texture = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, texture);
		for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
			gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		return texture;
	}

	#program(fragment: string): WebGLProgram {
		const gl = this.#gl;
		const program = gl.createProgram();
		for (const [kind, code] of [
			[gl.VERTEX_SHADER, VERTEX],
			[gl.FRAGMENT_SHADER, fragment]
		] as const) {
			const shader = gl.createShader(kind)!;
			gl.shaderSource(shader, code);
			gl.compileShader(shader);
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS))
			throw new Error(gl.getProgramInfoLog(program) ?? 'no program');
		return program;
	}
}
