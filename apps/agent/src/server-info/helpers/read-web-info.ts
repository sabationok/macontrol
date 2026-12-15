import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { ServerWebInfo } from '@macontrol/contracts';
import { parseWebBuildPassport, type WebBuildPassport } from './web-build-passport';

function builtAt(dir: string): string | null {
  try {
    return statSync(join(dir, 'index.html')).mtime.toISOString();
  } catch {
    return null;
  }
}

/** Яку збірку Web UI зараз віддасть express.static: опубліковану, якщо в ній є index.html, інакше з бандла. */
export function readWebInfo(publishedDir: string, bundleDir: string | null): ServerWebInfo {
  const published = builtAt(publishedDir);
  if (published) return { source: 'published', dir: publishedDir, builtAt: published, ...passport(publishedDir) };
  const bundled = bundleDir ? builtAt(bundleDir) : null;
  if (bundleDir && bundled) return { source: 'bundle', dir: bundleDir, builtAt: bundled, ...passport(bundleDir) };
  return { source: null, dir: null, builtAt: null, version: null, buildNumber: null, commit: null };
}

/** Паспорт збірки поруч з index.html (`build-info.json`); немає — null-и. */
function passport(dir: string): WebBuildPassport {
  try {
    return parseWebBuildPassport(JSON.parse(readFileSync(join(dir, 'build-info.json'), 'utf8')));
  } catch {
    return parseWebBuildPassport(null);
  }
}
