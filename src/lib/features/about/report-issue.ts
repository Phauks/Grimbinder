import type { BuildInfo } from '#lib/build-info.ts';

import { REPOSITORY_URL } from '#lib/core/brand.ts';

export { REPOSITORY_URL };

/** The code this very build was made from, which the AGPL (section 13) has a site offer its users. */
export const sourceUrl = (info: BuildInfo): string => `${REPOSITORY_URL}/tree/${info.commit}`;

/** The licence of that code, with no warranty, as it stood in this build. */
export const licenceUrl = (info: BuildInfo): string =>
	`${REPOSITORY_URL}/blob/${info.commit}/NOTICE.md`;

export function shortCommit(info: BuildInfo): string {
	return info.commit.slice(0, 7);
}

/** One line identifying the build, as shown at the end of the menu and pasted into reports. */
export function describeBuild(info: BuildInfo): string {
	return `v${info.version} · ${shortCommit(info)} · ${info.branch} · ${info.channel} · built ${info.builtAt}`;
}
