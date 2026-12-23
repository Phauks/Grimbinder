import type { FieldSpec } from './field-spec.ts';

/**
 * What `about` says of each setting, by the key the built app has in its place, so only screens
 * with a guide download it. Empty in dev, tests and the Worker, where each spec has its own text:
 * the build fills it (`guide-texts.ts` at the root).
 */
export const GUIDE_TEXTS: Readonly<Record<string, string>> = {};

/** What a setting means, for a guide: the one way to read a text given with `about`. */
export const aboutOf = ({ guide = '' }: FieldSpec): string => GUIDE_TEXTS[guide] ?? guide;
