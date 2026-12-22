import { describe, expect, it } from 'vitest';
import { resultLines, runScript } from './side-by-side.ts';

const node = (code: string) => runScript('sample', process.execPath, ['-e', code]);

describe('side-by-side', () => {
	it('keeps the output and exit code of a script that fails', async () => {
		const result = await node("console.log('out'); console.error('err'); process.exit(3)");
		expect(result.code).toBe(3);
		expect(result.output).toContain('out');
		expect(result.output).toContain('err');
		expect(resultLines([result])[0]).toMatch(/^sample: FAILED in \d+ s$/);
	});

	it('passes a script that ends well', async () => {
		const result = await node("console.log('fine')");
		expect(result.code).toBe(0);
		expect(resultLines([result])[0]).toMatch(/^sample: passed/);
	});

	it('counts a script stopped by a signal, or that cannot start, as failed', async () => {
		expect((await node("process.kill(process.pid, 'SIGKILL')")).code).toBe(1);
		const missing = await runScript('missing', '/no/such/command', []);
		expect(missing.code).toBe(1);
		expect(missing.output).toContain('ENOENT');
	});
});
