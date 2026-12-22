// `HUB_STUDIO_CXX` / `CXX` may hold either an absolute path or a bare command name
// (`x86_64-w64-mingw32-g++` on the Linux runner). existsSync() cannot validate the
// latter, so command names are looked up on PATH - with PATHEXT on Windows.
import { statSync } from 'node:fs';
import { delimiter, resolve } from 'node:path';

const windowsExtensions = '.COM;.EXE;.BAT;.CMD';

export function resolveExecutable(candidate, options = {}) {
  if (!candidate) return null;
  const searchPath = options.path ?? process.env.PATH ?? '';
  const platform = options.platform ?? process.platform;
  const pathExt = options.pathExt ?? process.env.PATHEXT ?? windowsExtensions;
  const cwd = options.cwd ?? process.cwd();
  const extensions = platform === 'win32' ? ['', ...pathExt.split(';').filter(Boolean)] : [''];
  const directories = candidate.includes('/') || candidate.includes('\\')
    ? [cwd]
    : searchPath.split(delimiter).filter(Boolean).map((directory) => directory.replace(/^"(.*)"$/, '$1'));

  for (const directory of directories) {
    for (const extension of extensions) {
      const full = resolve(cwd, directory, candidate + extension);
      try {
        // Absolute results remain valid when the build changes the child cwd.
        if (statSync(full).isFile()) return full;
      } catch {
        // Missing entries and inaccessible PATH directories are not candidates.
      }
    }
  }
  return null;
}
