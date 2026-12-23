import { describe, expect, it } from 'vitest';
import packageJson from '../package.json' with { type: 'json' };
import { deploys } from './test-before-deploy.ts';

describe('test-before-deploy', () => {
	it('tests only the build that goes live', () => {
		expect(deploys({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' })).toBe(true);
		expect(deploys({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'claude/a-branch' })).toBe(false);
		expect(deploys({ CI: 'true' })).toBe(false);
	});

	it('runs before the build', () => {
		expect(packageJson.scripts.build).toMatch(
			/^node scripts\/test-before-deploy\.ts --run && vite build/
		);
	});
});
