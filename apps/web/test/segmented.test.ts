import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ButtonGroup, Select } from '@sabationok/umbra-ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { switchElement } from '../src/ui-shim/Segmented.ts';
import { isOwnBlock, splitSectionBlocks } from '../src/sdui/section-blocks.ts';
import { ViewSwitch } from '../src/ui-shim/ViewSwitch.ts';

const options = Array.from({ length: 6 }, (_, index) => ({ value: String(index), label: 'Item ' + index }));

test('five options keep the segmented control and its marker', () => {
  const element = switchElement({ options: options.slice(0, 5), marked: '1', value: '2', width: 'fill', onChange() {} });
  assert.equal(element.type, ButtonGroup);
  assert.ok('marked' in element.props && 'width' in element.props);
  assert.equal(element.props.marked, '1');
  assert.equal(element.props.width, 'fill');
  assert.match(renderToStaticMarkup(element), /Item 4/);
});

test('six options use the current item as the select label and forward changes', () => {
  let selected = '3';
  const element = switchElement({ options, value: selected, onChange: (value) => { selected = value; } });
  assert.equal(element.type, Select);
  assert.ok('label' in element.props);
  assert.equal(element.props.label, 'Item 3');
  assert.match(renderToStaticMarkup(element), /Item 3/);
  element.props.onChange('5');
  assert.equal(selected, '5');
});

test('five options that do not fit the width become the select too', () => {
  const element = switchElement({ options: options.slice(0, 5), value: '2', onChange() {} }, true);
  assert.equal(element.type, Select);
  assert.equal((element.props as { label: string }).label, 'Item 2');
});

for (const count of [5, 6]) {
  test(`page and panel layouts keep their placement with ${count} options`, () => {
    const props = { options: options.slice(0, count), value: '2', sticky: true, onChange() {}, children: (id: string) => 'body ' + id };
    const page = renderToStaticMarkup(createElement(ViewSwitch, { ...props, layout: 'page' }));
    assert.match(page, /<div class="u-page-tabs" data-sticky="true">/);
    assert.match(page, /body 2/);
    assert.doesNotMatch(page, /u-panel/);
    const panel = renderToStaticMarkup(createElement(ViewSwitch, { ...props, layout: 'panel' }));
    assert.match(panel, /<div class="u-tabs-node-head" style="position:sticky">/);
    assert.match(panel, /body 2/);
    // Перемикач — на фоні сторінки: картка (`u-panel`) йде після нього і містить лише вміст пунктів.
    const head = panel.slice(0, panel.indexOf('u-panel'));
    assert.ok(head.includes('u-tabs-node-head'));
    assert.doesNotMatch(panel.slice(panel.indexOf('u-panel')), /u-tabs-node-head/);
    if (count === 5) {
      assert.match(panel, /data-width="fill"/);
      assert.doesNotMatch(page, /data-width="fill"/);
    }
  });
}

test('a section splits at a tabs node: children before stay in the card above, the switch is its own block', () => {
  const node = (id: string, type: string) => ({ id, type }) as never;
  const blocks = splitSectionBlocks([node('a', 'row'), node('b', 'row'), node('t', 'tabs'), node('c', 'row'), node('l', 'list'), node('d', 'row')]);
  assert.deepEqual(blocks.map((block) => block.map((n) => (n as { id: string }).id)), [['a', 'b'], ['t'], ['c'], ['l'], ['d']]);
  assert.ok(isOwnBlock(node('t', 'tabs')));
  assert.equal(splitSectionBlocks([node('t', 'tabs')]).length, 1);
});
