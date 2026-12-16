import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ButtonGroup, NavTabs, Select } from '@sabationok/umbra-ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { switchElement, TabsHeader } from '../src/ui-shim/Segmented.ts';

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
  test(`page and block headers keep their placement with ${count} options`, () => {
    const props = { options: options.slice(0, count), value: '2', sticky: true, onChange() {} };
    const page = renderToStaticMarkup(TabsHeader({ ...props, page: true }));
    assert.match(page, /^<div class="u-page-tabs" data-sticky="true">/);
    assert.doesNotMatch(page, /u-panel/);
    const block = renderToStaticMarkup(TabsHeader(props));
    assert.match(block, /^<div class="u-tabs-node-head" style="position:sticky">/);
    assert.doesNotMatch(block, /u-panel/);
  });
}

test('tabs look uses NavTabs in the centred block header with the same select fallback', () => {
  const props = { look: 'tabs' as const, options: options.slice(0, 5), value: '2', onChange() {} };
  const header = renderToStaticMarkup(TabsHeader(props));
  assert.match(header, /u-tabs-node-head--tabs/);
  assert.match(header, /Item 4/);
  assert.equal(switchElement(props).type, NavTabs);
  assert.equal(switchElement(props, true).type, Select);
  assert.equal(switchElement({ ...props, options }).type, Select);
});
