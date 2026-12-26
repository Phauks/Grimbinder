/**
 * What a shader layer holds besides a name (M201): its code, and the settings whoever wrote it
 * lets other people change. The code is checked by shader-check.ts wherever a background is read.
 */
import { isObject } from '#lib/core/data/validate.ts';
import {
	cleanParam,
	colour,
	range,
	toggle,
	type ColourParam,
	type RangeParam,
	type ToggleParam
} from './params.ts';
import { checkShader, isSettingName, type ShaderCheck } from './shader-check.ts';

export type ShaderSetting = ColourParam | RangeParam | ToggleParam;

export interface ShaderSource {
	code: string;
	/** Each is a value the code can name, by its id. */
	settings: readonly ShaderSetting[];
}

export const MAX_SHADER_SETTINGS = 12;
export const MAX_SETTING_LABEL = 40;
/** The furthest from 0 a slider goes. */
export const MAX_SETTING_VALUE = 1000;
/** The parts a slider's way is cut into, at most. */
const MAX_STEPS = 10_000;

const UNITS = ['times', 'percent', 'count', 'degrees'] as const;

const within = (raw: unknown): raw is number =>
	typeof raw === 'number' && Math.abs(raw) <= MAX_SETTING_VALUE;

/** One setting cleaned up, or what is wrong with it. */
export function readSetting(raw: unknown): ShaderSetting | string {
	if (!isObject(raw)) return 'is an object';
	const { id, type } = raw;
	if (typeof id !== 'string' || !isSettingName(id))
		return 'needs a name of letters and numbers that a shader doesn’t use already';
	const label =
		(typeof raw.label === 'string' ? raw.label.trim().slice(0, MAX_SETTING_LABEL) : '') || id;
	if (type === 'colour') {
		const made = colour(id, label, '#ffffff');
		return { ...made, value: String(cleanParam(made, raw.value)) };
	}
	if (type === 'toggle') return toggle(id, label, raw.value === true);
	if (type !== 'range') return 'must be a colour, a range or a toggle';
	const { min, max, step } = raw;
	if (!within(min) || !within(max) || min >= max)
		return `needs a lowest and a highest number, from -${MAX_SETTING_VALUE} to ${MAX_SETTING_VALUE}`;
	if (typeof step !== 'number' || !(step > 0) || (max - min) / step > MAX_STEPS)
		return 'needs a step bigger than 0 that isn’t too small for how far it goes';
	const unit = UNITS.find((u) => u === raw.unit);
	const made = range(id, label, min, [min, max, step], unit);
	return { ...made, value: Number(cleanParam(made, raw.value)) };
}

/** Whether a shader's code can be drawn, and how much work it is. */
export const shaderCheck = ({ code, settings }: ShaderSource): ShaderCheck =>
	checkShader(
		code,
		settings.map(({ id }) => id)
	);

/**
 * A shader as shared, or what is wrong with it. `unfinished` keeps code that doesn't pass yet, for
 * whoever is still writing it on their own device; it is never drawn (Layers.svelte checks again).
 */
export function readShader(raw: unknown, unfinished = false): ShaderSource | string {
	if (!isObject(raw) || typeof raw.code !== 'string') return 'needs its shader’s code';
	const given = raw.settings ?? [];
	if (!Array.isArray(given) || given.length > MAX_SHADER_SETTINGS)
		return `may have ${MAX_SHADER_SETTINGS} settings at most`;
	const settings: ShaderSetting[] = [];
	for (const [i, item] of given.entries()) {
		const setting = readSetting(item);
		if (typeof setting === 'string') return `setting ${i + 1} ${setting}`;
		if (settings.some(({ id }) => id === setting.id)) return `has two settings named ${setting.id}`;
		settings.push(setting);
	}
	const shader: ShaderSource = { code: raw.code, settings };
	if (unfinished) return shader;
	const check = shaderCheck(shader);
	return check.ok
		? shader
		: `has a shader that can’t be used. Line ${check.line}: ${check.problem}`;
}

/** What a new shader layer starts as: waves of light, with something of each kind to change. */
export const FIRST_SHADER: ShaderSource = {
	code: `// p: the place, 0, 0 in the middle.
// t: the time in seconds.
vec4 draw(vec2 p, float t) {
  float wave = fbm(vec3(p * size, t * speed), 4);
  float light = smoothstep(0.35, 0.8, wave);
  vec3 c = mix(deep, bright, light);
  // Last, how solid it is: 0 to 1.
  return vec4(c, 1.0);
}`,
	settings: [
		colour('deep', 'Deep colour', '#101a33'),
		colour('bright', 'Bright colour', '#4f86c6'),
		range('size', 'Size', 2.5, [0.5, 8, 0.1], 'times'),
		range('speed', 'Speed', 0.08, [0, 1, 0.01], 'times')
	]
};
