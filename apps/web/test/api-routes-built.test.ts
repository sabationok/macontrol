import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';
import ts from 'typescript';

const root = join(import.meta.dirname, '../src/app/api');
const methods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
const stacks = new Set(['publicRoute', 'sessionRoute', 'previewOpenRoute', 'storeAdminRoute', 'storeTokenRoute']);

it('builds every API method with a shared stack', () => {
  const routes = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(path => path.endsWith('/route.ts') || path === 'route.ts');
  assert.ok(routes.length);
  for (const path of routes) {
    const file = ts.createSourceFile(path, readFileSync(join(root, path), 'utf8'), ts.ScriptTarget.Latest);
    const imported = new Set<string>();
    for (const node of file.statements) {
      if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier) || node.moduleSpecifier.text !== '@/server/api') continue;
      const bindings = node.importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings)) continue;
      for (const item of bindings.elements) {
        if (stacks.has((item.propertyName ?? item.name).text)) imported.add(item.name.text);
      }
    }
    assert.ok(imported.size, path);
    let count = 0;
    for (const node of file.statements) {
      assert.ok(!ts.isExportDeclaration(node), path);
      if (!ts.canHaveModifiers(node) || !ts.getModifiers(node)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
      assert.ok(ts.isVariableStatement(node), path);
      for (const decl of node.declarationList.declarations) {
        if (!methods.has(decl.name.getText(file))) continue;
        count++;
        const call = decl.initializer;
        assert.ok(call && ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression), path);
        assert.equal(call.expression.name.text, 'handle', path);
        let source = call.expression.expression;
        while (ts.isCallExpression(source) && ts.isPropertyAccessExpression(source.expression)) {
          assert.ok(['guard', 'use', 'intercept'].includes(source.expression.name.text), path);
          source = source.expression.expression;
        }
        assert.ok(ts.isCallExpression(source) && ts.isIdentifier(source.expression) && imported.has(source.expression.text), path);
      }
    }
    assert.ok(count, path);
  }
});
