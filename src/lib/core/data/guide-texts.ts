/**
 * What `about` says of each setting, by the key the built app has in its place, so only screens
 * with a guide download it. Empty in dev, tests and the Worker, where each spec has its own text:
 * the build fills it (`guide-texts.ts` at the root).
 */
export const GUIDE_TEXTS: Readonly<Record<string, string>> = {};
