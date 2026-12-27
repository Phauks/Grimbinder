/** Graphics drawn by the processor, whatever the browser says about it (by its renderer's name). */
const IN_SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * A WebGL2 context on a real graphics chip, or nothing: one drawn in software is slower than the
 * processor's own path, both for finding the person and for drawing them.
 */
export function chipContext(
	canvas: HTMLCanvasElement | OffscreenCanvas,
	options?: WebGLContextAttributes
): WebGL2RenderingContext | undefined {
	const gl = canvas.getContext('webgl2', {
		...options,
		failIfMajorPerformanceCaveat: true
	}) as WebGL2RenderingContext | null;
	if (!gl) return;
	const names = gl.getExtension('WEBGL_debug_renderer_info');
	const renderer = gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
	if (!IN_SOFTWARE.test(String(renderer))) return gl;
}
