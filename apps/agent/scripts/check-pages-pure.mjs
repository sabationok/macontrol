import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('../src/', import.meta.url));
const FORBIDDEN = /\.service|\.repository|\/entities\/|@nestjs\//;

// TODO(cleanup): shrinks as each module moves (spec Крок 6)
const ALLOWED = new Set([
  'groups/pages/groups-list-page.ts:../entities/group-chat.entity',
  'security/pages/security-page.ts:../services/security-policy.service',
  'traffic/pages/traffic-limits-page.ts:../entities/traffic-app-limit.entity',
  'traffic/pages/traffic-network-page.ts:../entities/network.entity',
  'traffic/pages/traffic-network-page.ts:../services/networks.service',
  'traffic/pages/traffic-page.ts:../services/traffic.service',
]);

const problems = [];

// Page ids are built by `pageId(module, ...segments)` or come from a named constant, never written as a literal
// (docs/web-routes-spec.md). Checked everywhere under src: `page: '<id>'` and a UiPage-shaped object with a literal `id`.
function checkLiteralPageIds(file, path) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const names = (node) => node.properties.map((p) => p.name && ts.isIdentifier(p.name) && p.name.text);
  const report = (node, what) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    problems.push(`src/${path}:${line + 1}  page id written as a literal (${what}), use pageId() or a constant`);
  };
  function visit(node) {
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === 'page' && ts.isStringLiteralLike(node.initializer)) {
      report(node, `page: '${node.initializer.text}'`);
    }
    if (ts.isObjectLiteralExpression(node)) {
      const keys = names(node);
      if (keys.includes('module') && keys.includes('title') && keys.includes('children')) {
        const id = node.properties.find((p) => ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === 'id');
        if (id && ts.isStringLiteralLike(id.initializer)) report(id, `id: '${id.initializer.text}'`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

function walkAll(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) walkAll(file);
    else if (entry.isFile() && entry.name.endsWith('.ts')) checkLiteralPageIds(file, relative(ROOT, file).split(sep).join('/'));
  }
}

function check(file, path) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);

  function visit(node) {
    let specifier;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier;
    } else if (ts.isExternalModuleReference(node)) {
      specifier = node.expression;
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      specifier = node.argument.literal;
    } else if (ts.isCallExpression(node) && (
      node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require')
    )) {
      specifier = node.arguments[0];
    }
    if (specifier && ts.isStringLiteralLike(specifier) && FORBIDDEN.test(specifier.text) && !ALLOWED.has(`${path}:${specifier.text}`)) {
      const { line } = source.getLineAndCharacterOfPosition(specifier.getStart(source));
      problems.push(`src/${path}:${line + 1}  ${specifier.text}`);
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
}

function walk(dir, inPages = false) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) walk(file, inPages || entry.name === 'pages');
    else if (inPages && entry.isFile() && entry.name.endsWith('.ts')) {
      check(file, relative(ROOT, file).split(sep).join('/'));
    }
  }
}

walk(ROOT);
walkAll(ROOT);
if (problems.length) {
  console.error(`forbidden imports or page-id literals (${problems.length}):\n${problems.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log('no forbidden imports in pages outside the temporary allowlist, no page-id literals');
}
