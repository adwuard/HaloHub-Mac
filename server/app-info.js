import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const gitSha1Pattern = /^[0-9a-f]{40}$/;

export async function sourceAppInfo(projectRoot) {
  const { version } = JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8'));
  try {
    const [head, topLevel] = await Promise.all([
      execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot }),
      execFileAsync('git', ['rev-parse', '--show-toplevel'], { cwd: projectRoot })
    ]);
    if (resolve(topLevel.stdout.trim()) !== resolve(projectRoot)) return { version, gitSha1: null };
    const gitSha1 = head.stdout.trim();
    return { version, gitSha1: gitSha1Pattern.test(gitSha1) ? gitSha1 : null };
  } catch {
    return { version, gitSha1: null };
  }
}

export async function readAppInfo(projectRoot) {
  try {
    const info = JSON.parse(await readFile(join(projectRoot, 'BUILD-INFO.json'), 'utf8'));
    if (typeof info.version !== 'string' || !gitSha1Pattern.test(info.gitSha1)) {
      throw new Error('Invalid BUILD-INFO.json');
    }
    return { version: info.version, gitSha1: info.gitSha1 };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return sourceAppInfo(projectRoot);
  }
}
