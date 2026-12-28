import { render } from '@mantine-tests/core';
import { fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { LensSelect, LensSelectItem } from './LensSelect';

const TEST_DATA: LensSelectItem[] = [
  { value: 'item-1', view: <div>Item 1</div> },
  { value: 'item-2', view: <div>Item 2</div> },
  { value: 'item-3', view: <div>Item 3</div> },
  { value: 'item-4', view: <div>Item 4</div> },
  { value: 'item-5', view: <div>Item 5</div> },
];

describe('LensSelect', () => {
  // Rendering

  it('renders without crashing', () => {
    const { container } = render(<LensSelect />);
    expect(container).toBeTruthy();
  });

  it('renders without crashing with data', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    expect(container).toBeTruthy();
  });

  it('forwards ref', () => {
    const ref = React.createRef<HTMLDivElement>();
    render(<LensSelect ref={ref} data={TEST_DATA} />);
    expect(ref.current).toBeTruthy();
  });

  it('renders all items', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const items = container.querySelectorAll('[role="option"]');
    expect(items.length).toBe(5);
  });

  it('has listbox role', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const root = container.querySelector('[role="listbox"]');
    expect(root).toBeTruthy();
  });

  it('has aria-orientation attribute', () => {
    const { container } = render(<LensSelect data={TEST_DATA} orientation="vertical" />);
    const root = container.querySelector('[role="listbox"]');
    expect(root?.getAttribute('aria-orientation')).toBe('vertical');
  });

  // ─── aria-activedescendant ──────────────────────────────────────────────────
  //
  // The listbox owns focus (it has tabIndex + onKeyDown) and the options never do, which is the
  // correct ARIA listbox pattern — but it only works for assistive tech if the listbox advertises
  // the active option through `aria-activedescendant`. Without it, arrow keys move the selection
  // visually while a screen reader stays silent.
  //
  // These assert the wiring rather than a symptom: `aria-activedescendant` must resolve to a real
  // element in the DOM, and it must follow keyboard navigation.

  // Looked up by attribute rather than `#id`: React generates ids like `_r_1_` today, but React 18
  // produced `:r0:`, which is not a valid CSS selector. Matching on the attribute keeps these tests
  // independent of that format.
  const optionById = (container: HTMLElement, id: string | null) =>
    id ? container.querySelector(`[id="${id}"]`) : null;

  it('points aria-activedescendant at the selected option', () => {
    const { container } = render(<LensSelect data={TEST_DATA} defaultValue="item-3" />);
    const root = container.querySelector('[role="listbox"]')!;
    const activeId = root.getAttribute('aria-activedescendant');

    expect(activeId).toBeTruthy();

    const referenced = optionById(container, activeId);
    expect(referenced).toBeTruthy();
    expect(referenced?.getAttribute('role')).toBe('option');
    expect(referenced?.getAttribute('data-index')).toBe('2');
    expect(referenced?.getAttribute('aria-selected')).toBe('true');
  });

  it('moves aria-activedescendant when navigating with the keyboard', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const root = container.querySelector('[role="listbox"]')!;

    const before = root.getAttribute('aria-activedescendant');
    fireEvent.keyDown(root, { key: 'ArrowRight' });
    const after = root.getAttribute('aria-activedescendant');

    expect(after).not.toBe(before);
    expect(optionById(container, after)?.getAttribute('data-index')).toBe('1');
  });

  it('gives every option a unique id', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const ids = Array.from(container.querySelectorAll('[role="option"]')).map((el) => el.id);

    expect(ids).toHaveLength(5);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the options out of the tab order (focus belongs to the listbox)', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const options = container.querySelectorAll('[role="option"]');

    // The a11y linter suggests tabIndex on the options; that would be wrong for this pattern and
    // would put five extra stops in the tab order of every LensSelect.
    options.forEach((option) => expect(option.hasAttribute('tabindex')).toBe(false));
    expect(container.querySelector('[role="listbox"]')?.getAttribute('tabindex')).toBe('0');
  });

  // Default value / selection

  it('selects the first item by default', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const active = container.querySelector('[data-active]');
    expect(active).toBeTruthy();
    expect(active?.getAttribute('data-index')).toBe('0');
  });

  it('selects the item matching defaultValue', () => {
    const { container } = render(<LensSelect data={TEST_DATA} defaultValue="item-3" />);
    const active = container.querySelector('[data-active]');
    expect(active?.getAttribute('data-index')).toBe('2');
  });

  // Controlled value

  it('supports controlled value', () => {
    const { container, rerender } = render(<LensSelect data={TEST_DATA} value="item-2" />);
    let active = container.querySelector('[data-active]');
    expect(active?.getAttribute('data-index')).toBe('1');

    rerender(<LensSelect data={TEST_DATA} value="item-4" />);
    active = container.querySelector('[data-active]');
    expect(active?.getAttribute('data-index')).toBe('3');
  });

  // Click selection

  it('selects item on click', () => {
    const onChange = jest.fn();
    const { container } = render(<LensSelect data={TEST_DATA} onChange={onChange} />);
    const items = container.querySelectorAll('[role="option"]');
    fireEvent.click(items[2]);
    expect(onChange).toHaveBeenCalledWith('item-3');
  });

  it('centers the lens on the selected option during keyboard navigation', async () => {
    const user = userEvent.setup();
    const { getAllByRole, getByRole } = render(
      <LensSelect data={TEST_DATA} itemSize={36} magnification={2.5} expandOnHover />
    );
    const root = getByRole('listbox');
    // jsdom does not implement :focus-visible.
    const matches = root.matches.bind(root);
    jest.spyOn(root, 'matches').mockImplementation((s) => s === ':focus-visible' || matches(s));
    const options = getAllByRole('option');
    const scale = (i: number) => (options[i].firstElementChild as HTMLElement).style.transform;

    await user.tab();
    expect(scale(0)).toBe('scale(2.5)');
    await user.keyboard('{ArrowRight}');
    expect(scale(1)).toBe('scale(2.5)');
    expect(scale(0)).toBe(scale(2));
    expect(parseFloat(options[0].style.marginLeft)).toBeGreaterThan(0);
    expect(scale(4)).toBe('scale(1)');
    await user.keyboard('{End}');
    expect(scale(4)).toBe('scale(2.5)');
    await user.tab();
    expect(options.every((_, index) => scale(index) === 'scale(1)')).toBe(true);
  });

  it('lets the pointer override the keyboard lens until it leaves the track', () => {
    const { getAllByRole, getByRole } = render(<LensSelect data={TEST_DATA} />);
    const options = getAllByRole('option');
    const track = options[0].parentElement!;
    const scale = (i: number) => (options[i].firstElementChild as HTMLElement).style.transform;
    const rect = options[4].getBoundingClientRect();
    jest.spyOn(options[4], 'getBoundingClientRect').mockReturnValue({ ...rect, left: 400 });

    fireEvent.mouseMove(track, { clientX: 400 });
    fireEvent.keyDown(getByRole('listbox'), { key: 'ArrowRight' });
    expect(scale(4)).toBe('scale(2)');
    expect(scale(1)).toBe('scale(1)');
    fireEvent.mouseLeave(track);
    expect(scale(4)).toBe('scale(1)');
    expect(scale(1)).toBe('scale(2)');
  });

  // Keyboard navigation — horizontal

  it('navigates right with ArrowRight (horizontal)', () => {
    const onChange = jest.fn();
    const { container } = render(<LensSelect data={TEST_DATA} onChange={onChange} />);
    const root = container.querySelector('[role="listbox"]')!;
    fireEvent.keyDown(root, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('item-2');
  });

  it('navigates left with ArrowLeft (horizontal)', () => {
    const onChange = jest.fn();
    const { container } = render(
      <LensSelect data={TEST_DATA} defaultValue="item-3" onChange={onChange} />
    );
    const root = container.querySelector('[role="listbox"]')!;
    fireEvent.keyDown(root, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenCalledWith('item-2');
  });

  // Keyboard navigation — vertical

  it('navigates down with ArrowDown (vertical)', () => {
    const onChange = jest.fn();
    const { container } = render(
      <LensSelect data={TEST_DATA} orientation="vertical" onChange={onChange} />
    );
    const root = container.querySelector('[role="listbox"]')!;
    fireEvent.keyDown(root, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenCalledWith('item-2');
  });

  // Home / End

  it('navigates to first item with Home', () => {
    const onChange = jest.fn();
    const { container } = render(
      <LensSelect data={TEST_DATA} defaultValue="item-4" onChange={onChange} />
    );
    const root = container.querySelector('[role="listbox"]')!;
    fireEvent.keyDown(root, { key: 'Home' });
    expect(onChange).toHaveBeenCalledWith('item-1');
  });

  it('navigates to last item with End', () => {
    const onChange = jest.fn();
    const { container } = render(<LensSelect data={TEST_DATA} onChange={onChange} />);
    const root = container.querySelector('[role="listbox"]')!;
    fireEvent.keyDown(root, { key: 'End' });
    expect(onChange).toHaveBeenCalledWith('item-5');
  });

  // Loop

  it('loops from last to first when loop is enabled', () => {
    const onChange = jest.fn();
    const { container } = render(
      <LensSelect data={TEST_DATA} defaultValue="item-5" loop onChange={onChange} />
    );
    const root = container.querySelector('[role="listbox"]')!;
    fireEvent.keyDown(root, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('item-1');
  });

  it('does not loop when loop is disabled', () => {
    const onChange = jest.fn();
    const { container } = render(
      <LensSelect data={TEST_DATA} defaultValue="item-5" onChange={onChange} />
    );
    const root = container.querySelector('[role="listbox"]')!;
    fireEvent.keyDown(root, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('item-5');
  });

  // Indicator

  it('renders indicator by default', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const indicator = container.querySelector('.mantine-LensSelect-indicator');
    expect(indicator).toBeTruthy();
  });

  it('does not render indicator when withIndicator is false', () => {
    const { container } = render(<LensSelect data={TEST_DATA} withIndicator={false} />);
    const indicator = container.querySelector('.mantine-LensSelect-indicator');
    expect(indicator).toBeNull();
  });

  // Orientation data attribute

  it('sets horizontal orientation by default', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const root = container.querySelector('[role="listbox"]');
    expect(root?.getAttribute('data-orientation')).toBe('horizontal');
  });

  it('sets vertical orientation', () => {
    const { container } = render(<LensSelect data={TEST_DATA} orientation="vertical" />);
    const root = container.querySelector('[role="listbox"]');
    expect(root?.getAttribute('data-orientation')).toBe('vertical');
  });

  // Custom rendering

  it('uses renderItem when provided', () => {
    const renderItem = jest.fn((item) => <span data-testid="custom">{String(item.value)}</span>);
    const { container } = render(<LensSelect data={TEST_DATA} renderItem={renderItem} />);
    const custom = container.querySelectorAll('[data-testid="custom"]');
    expect(custom.length).toBe(5);
    expect(renderItem).toHaveBeenCalledTimes(5);
  });

  // Empty data

  it('renders without items when data is empty', () => {
    const { container } = render(<LensSelect data={[]} />);
    const items = container.querySelectorAll('[role="option"]');
    expect(items.length).toBe(0);
  });

  // Compound component

  it('has Indicator static component', () => {
    expect(LensSelect.Indicator).toBeDefined();
    expect(LensSelect.Indicator.displayName).toBe('LensSelectIndicator');
  });

  // Variants

  it('applies default variant data attribute', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const root = container.querySelector('[data-variant="default"]');
    expect(root).toBeTruthy();
  });

  it('applies outline variant data attribute', () => {
    const { container } = render(<LensSelect data={TEST_DATA} variant="outline" />);
    const root = container.querySelector('[data-variant="outline"]');
    expect(root).toBeTruthy();
  });

  // Pill mode

  it('renders pills when view is not provided', () => {
    const pillData = [{ value: '1' }, { value: '2' }, { value: '3' }];
    const { container } = render(<LensSelect data={pillData} />);
    const pills = container.querySelectorAll('[data-pill]');
    expect(pills.length).toBe(3);
  });

  it('does not render pills when view is provided', () => {
    const { container } = render(<LensSelect data={TEST_DATA} />);
    const pills = container.querySelectorAll('[data-pill]');
    expect(pills.length).toBe(0);
  });

  // selectionMode

  it('does not have click handler in hover mode', () => {
    const onChange = jest.fn();
    const { container } = render(
      <LensSelect data={TEST_DATA} selectionMode="hover" onChange={onChange} />
    );
    const items = container.querySelectorAll('[role="option"]');
    fireEvent.click(items[2]);
    expect(onChange).not.toHaveBeenCalled();
  });

  // indicatorProps

  it('passes indicatorProps to the built-in indicator', () => {
    const { container } = render(
      <LensSelect data={TEST_DATA} indicatorProps={{ variant: 'outline' }} />
    );
    const indicator = container.querySelector('[data-variant="outline"][data-active-index]');
    expect(indicator).toBeTruthy();
  });

  // Explicit LensSelect.Indicator as child

  it('renders explicit LensSelect.Indicator as child', () => {
    const { container } = render(
      <LensSelect data={TEST_DATA} withIndicator={false}>
        <LensSelect.Indicator variant="outline" />
      </LensSelect>
    );
    const indicator = container.querySelector('[data-variant="outline"][data-active-index]');
    expect(indicator).toBeTruthy();
  });

  // Count mode

  it('renders N pills with count prop', () => {
    const { container } = render(<LensSelect count={5} />);
    const items = container.querySelectorAll('[role="option"]');
    expect(items.length).toBe(5);
  });

  it('count mode generates values 1..N', () => {
    const onChange = jest.fn();
    const { container } = render(<LensSelect count={3} onChange={onChange} />);
    const items = container.querySelectorAll('[role="option"]');
    fireEvent.click(items[2]);
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it('count mode with min/max generates interpolated values', () => {
    const onChange = jest.fn();
    const { container } = render(<LensSelect count={3} min={0} max={100} onChange={onChange} />);
    const items = container.querySelectorAll('[role="option"]');
    expect(items.length).toBe(3);
    // First item = 0, click last item = 100
    fireEvent.click(items[2]);
    expect(onChange).toHaveBeenCalledWith(100);
    // Click first item = 0
    fireEvent.click(items[0]);
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it('step mode generates values at step intervals', () => {
    const onChange = jest.fn();
    const { container } = render(<LensSelect min={0} max={100} step={25} onChange={onChange} />);
    const items = container.querySelectorAll('[role="option"]');
    expect(items.length).toBe(5); // 0, 25, 50, 75, 100
    fireEvent.click(items[1]);
    expect(onChange).toHaveBeenCalledWith(25);
    fireEvent.click(items[4]);
    expect(onChange).toHaveBeenCalledWith(100);
  });

  it('data prop takes priority over count', () => {
    const { container } = render(<LensSelect data={TEST_DATA} count={20} />);
    const items = container.querySelectorAll('[role="option"]');
    expect(items.length).toBe(5); // data has 5, not 20
  });

  it('count=0 renders empty', () => {
    const { container } = render(<LensSelect count={0} />);
    const items = container.querySelectorAll('[role="option"]');
    expect(items.length).toBe(0);
  });

  it('count=1 renders single pill', () => {
    const { container } = render(<LensSelect count={1} />);
    const items = container.querySelectorAll('[role="option"]');
    expect(items.length).toBe(1);
  });

  it('count=1 with min/max returns min value', () => {
    const onChange = jest.fn();
    const { container } = render(<LensSelect count={1} min={10} max={90} onChange={onChange} />);
    const items = container.querySelectorAll('[role="option"]');
    fireEvent.click(items[0]);
    expect(onChange).toHaveBeenCalledWith(10);
  });

  it('min > max swaps range', () => {
    const onChange = jest.fn();
    const { container } = render(<LensSelect count={3} min={100} max={0} onChange={onChange} />);
    const items = container.querySelectorAll('[role="option"]');
    fireEvent.click(items[0]);
    expect(onChange).toHaveBeenCalledWith(0);
    fireEvent.click(items[2]);
    expect(onChange).toHaveBeenCalledWith(100);
  });

  it('precision controls decimal places', () => {
    const onChange = jest.fn();
    const { container } = render(
      <LensSelect count={3} min={0} max={1} precision={2} onChange={onChange} />
    );
    const items = container.querySelectorAll('[role="option"]');
    fireEvent.click(items[1]);
    expect(onChange).toHaveBeenCalledWith(0.5);
  });

  it('renders pills in count mode', () => {
    const { container } = render(<LensSelect count={5} />);
    const pills = container.querySelectorAll('[data-pill]');
    expect(pills.length).toBe(5);
  });
});
