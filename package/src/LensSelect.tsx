import {
  Box,
  BoxProps,
  createVarsResolver,
  ElementProps,
  factory,
  Factory,
  getBaseValue,
  getRadius,
  getThemeColor,
  StylesApiProps,
  useProps,
  useRandomClassName,
  useStyles,
  type MantineColor,
  type MantineRadius,
  type StyleProp,
} from '@mantine/core';
import { clamp, useIsomorphicEffect, useMergedRef, useUncontrolled } from '@mantine/hooks';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  closestItem,
  computeLensFactor,
  lensOver,
  lensUnder,
  probeLensRow,
  readMagnification,
  readLensRow,
  readRooms,
  startPendingTransitions,
  type LensProbe,
} from './lens-row';
import { LensSelectProvider, type LensSelectOrientation } from './LensSelect.context';
import { LensSelectIndicator, type LensSelectIndicatorProps } from './LensSelectIndicator';
import { LensSelectMediaVariables } from './LensSelectMediaVariables';
import classes from './LensSelect.module.css';

export interface LensSelectItem {
  /** Unique value identifying this item */
  value: string | number;

  /** Content rendered inside the item. When omitted, a default pill (rounded rectangle) is rendered. */
  view?: React.ReactNode;
}

export type LensSelectVariant = 'default' | 'outline';

export type LensSelectStylesNames =
  | 'root'
  | 'track'
  | 'item'
  | 'itemContent'
  | 'itemPill'
  | 'indicator';

export type LensSelectCssVariables = {
  root:
    | '--ls-transition-duration'
    | '--ls-item-size'
    | '--ls-magnification'
    | '--ls-range'
    | '--ls-gap'
    | '--ls-pill-height'
    | '--ls-pill-width'
    | '--ls-pill-radius'
    | '--ls-pill-color'
    | '--ls-pill-color-hover'
    | '--ls-pill-color-active'
    | '--ls-easing';
};

export interface LensSelectBaseProps {
  /** Array of items to display */
  data?: LensSelectItem[];

  /** Controlled selected value */
  value?: string | number;

  /** Uncontrolled initial value */
  defaultValue?: string | number;

  /** Called when the selected value changes */
  onChange?: (value: string | number) => void;

  /** Orientation of the items layout, `'horizontal'` by default */
  orientation?: LensSelectOrientation;

  /** Maximum magnification factor, `2` by default (200%) */
  magnification?: number;

  /** Number of adjacent items influenced by the lens effect, `3` by default */
  lensRange?: number;

  /** Enable scale effect on hover, `true` by default */
  withScale?: boolean;

  /** Enable opacity effect on hover, `false` by default */
  withOpacity?: boolean;

  /** Enable blur effect on hover, `false` by default */
  withBlur?: boolean;

  /** Min and max opacity range, `[0.4, 1]` by default */
  opacityRange?: [number, number];

  /** Min and max blur range in px, `[0, 3]` by default */
  blurRange?: [number, number];

  /** Base size of each item, `24` by default. A number of px or any CSS size. Supports responsive values. */
  itemSize?: StyleProp<number | string>;

  /** Gap between items, `10` by default. Supports responsive values. */
  gap?: StyleProp<number | string>;

  /** When true, items push neighbors apart during magnification (macOS Dock style), `false` by default */
  expandOnHover?: boolean;

  /** How items are selected: `'click'` (default) requires a click, `'hover'` auto-selects on hover */
  selectionMode?: 'click' | 'hover';

  /** Enable mouse wheel navigation, `false` by default. When active in hover mode, hover only applies the visual effect — selection is driven by the wheel. */
  withWheel?: boolean;

  /** Enable wrap-around navigation, `false` by default */
  loop?: boolean;

  /** Transition duration in ms, `200` by default */
  transitionDuration?: number;

  /** Transition easing function, `'ease-out'` by default. Presets: `'linear'`, `'ease-out'`, `'ease-in-out'`, `'spring'`, or a custom `cubic-bezier(...)` string. */
  easing?: 'linear' | 'ease-out' | 'ease-in-out' | 'spring' | (string & {});

  /** Custom render function for each item */
  renderItem?: (
    item: LensSelectItem,
    options: { active: boolean; scale: number; hovered: boolean }
  ) => React.ReactNode;

  /** Show selection indicator below/beside the active item, `true` by default */
  withIndicator?: boolean;

  /** Height of the default pill, `'100%'` by default. Supports responsive values. */
  pillHeight?: StyleProp<number | string>;

  /** Width (thickness) of the default pill in px, `4` by default. Supports responsive values. */
  pillWidth?: StyleProp<number>;

  /** Border radius of the default pill, `'xl'` by default */
  pillRadius?: MantineRadius;

  /** Color of the default pill (inactive state), uses `dimmed` by default */
  pillColor?: MantineColor;

  /** Color of the pill when hovered (not selected), uses theme primary light by default */
  hoverColor?: MantineColor;

  /** Color of the active pill and indicator, uses theme primary by default */
  activeColor?: MantineColor;

  /** Props passed to the built-in LensSelect.Indicator when `withIndicator` is true */
  indicatorProps?: LensSelectIndicatorProps;

  /** Accessible label for the component. `aria-label`, when given, wins over it. */
  ariaLabel?: string;

  /** Children (e.g. LensSelect.Indicator) */
  children?: React.ReactNode;

  /** Number of pills to generate. When provided without `data`, renders pills with numeric values.
   *  Use alone for values 1..N, or combine with `min`/`max` for a custom range. */
  count?: number;

  /** Minimum value of the generated range. Used with `count` or `step`. @default 0 when `max` is provided */
  min?: number;

  /** Maximum value of the generated range. Used with `count` or `step`. @default 100 when `min` is provided */
  max?: number;

  /** Step increment between generated values. When provided with `min`/`max`, overrides `count`.
   *  E.g., `min={0} max={100} step={10}` generates values 0, 10, 20, ..., 100. */
  step?: number;

  /** Number of decimal places for generated numeric values. @default 0 */
  precision?: number;
}

export interface LensSelectProps
  extends
    BoxProps,
    LensSelectBaseProps,
    StylesApiProps<LensSelectFactory>,
    ElementProps<'div', keyof LensSelectBaseProps> {}

export type LensSelectFactory = Factory<{
  props: LensSelectProps;
  ref: HTMLDivElement;
  stylesNames: LensSelectStylesNames;
  variant: LensSelectVariant;
  vars: LensSelectCssVariables;
  staticComponents: {
    Indicator: typeof LensSelectIndicator;
  };
}>;

const defaultProps: Partial<LensSelectProps> = {
  variant: 'default',
  orientation: 'horizontal',
  magnification: 2,
  lensRange: 3,
  withScale: true,
  withOpacity: false,
  withBlur: false,
  opacityRange: [0.4, 1],
  blurRange: [0, 3],
  itemSize: 24,
  gap: 10,
  easing: 'ease-out',
  expandOnHover: false,
  selectionMode: 'click',
  withWheel: false,
  loop: false,
  transitionDuration: 200,
  withIndicator: true,
  pillHeight: '100%',
  pillWidth: 4,
  pillRadius: 'xl',
  ariaLabel: 'Lens select',
};

const varsResolver = createVarsResolver<LensSelectFactory>(
  (
    theme,
    {
      transitionDuration,
      easing,
      magnification,
      lensRange,
      pillRadius,
      pillColor,
      hoverColor,
      activeColor,
    }
  ) => {
    const EASING_MAP: Record<string, string> = {
      linear: 'linear',
      'ease-out': 'ease-out',
      'ease-in-out': 'ease-in-out',
      spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    };
    const resolvedEasing = easing ? (EASING_MAP[easing] ?? easing) : undefined;

    return {
      root: {
        '--ls-transition-duration': `${transitionDuration}ms`,
        '--ls-easing': resolvedEasing,
        '--ls-magnification': String(magnification),
        '--ls-range': String(lensRange),
        '--ls-pill-radius': pillRadius !== undefined ? getRadius(pillRadius) : undefined,
        '--ls-pill-color': pillColor ? getThemeColor(pillColor, theme) : undefined,
        '--ls-pill-color-hover': hoverColor ? getThemeColor(hoverColor, theme) : undefined,
        '--ls-pill-color-active': activeColor ? getThemeColor(activeColor, theme) : undefined,
        '--ls-item-size': undefined as unknown as string,
        '--ls-gap': undefined as unknown as string,
        '--ls-pill-height': undefined as unknown as string,
        '--ls-pill-width': undefined as unknown as string,
      },
    };
  }
);

function round(value: number, precision: number): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function countDecimalPlaces(n: number): number {
  const s = String(n);
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
}

function generateItems(
  count: number | undefined,
  min: number | undefined,
  max: number | undefined,
  step: number | undefined,
  precision: number | undefined
): LensSelectItem[] {
  // step with min/max: generate at step intervals (ignores count)
  if (step != null && min != null && max != null) {
    const [lo, hi] = min <= max ? [min, max] : [max, min];
    const p = precision ?? countDecimalPlaces(step);
    const items: LensSelectItem[] = [];
    for (let v = lo; v <= hi; v += step) {
      items.push({ value: round(v, p) });
    }
    if (items.length > 0 && items[items.length - 1].value !== round(hi, p)) {
      items.push({ value: round(hi, p) });
    }
    return items;
  }

  // step with only min or max: need both, ignore step
  if (count == null || count <= 0) {
    return [];
  }

  // count without min/max: simple 1..N
  if (min == null && max == null) {
    return Array.from({ length: count }, (_, i) => ({ value: i + 1 }));
  }

  // count with min/max: linear interpolation
  const lo = min ?? 0;
  const hi = max ?? 100;
  const [rMin, rMax] = lo <= hi ? [lo, hi] : [hi, lo];
  const p = precision ?? 0;
  return Array.from({ length: count }, (_, i) => ({
    value: round(count === 1 ? rMin : rMin + (i / (count - 1)) * (rMax - rMin), p),
  }));
}

/** Whether the focus came from the keyboard. jsdom, where apps run their tests, may not know it. */
function isFocusVisible(node: HTMLElement) {
  try {
    return node.matches(':focus-visible');
  } catch {
    return false;
  }
}

/** A touch is followed by mouse events for the pages that know no fingers: they arrive within this. */
const TOUCH_MOUSE_DELAY = 1000;

export const LensSelect = factory<LensSelectFactory>((_props) => {
  const props = useProps('LensSelect', defaultProps, _props);
  const { ref, ...propsWithoutRef } = props as typeof props & { ref?: React.Ref<HTMLDivElement> };
  const {
    data,
    value,
    defaultValue,
    onChange,
    orientation,
    magnification,
    lensRange,
    withScale,
    withOpacity,
    withBlur,
    opacityRange,
    blurRange,
    itemSize,
    gap,
    expandOnHover,
    selectionMode,
    withWheel,
    loop,
    transitionDuration,
    easing: _easing,
    renderItem,
    withIndicator,
    pillHeight: _pillHeight,
    pillWidth: _pillWidth,
    pillRadius: _pillRadius,
    pillColor: _pillColor,
    hoverColor: _hoverColor,
    activeColor: _activeColor,
    indicatorProps,
    ariaLabel,
    children,
    count,
    min,
    max,
    step,
    precision,
    variant,
    classNames,
    style,
    styles,
    unstyled,
    vars,
    className,
    mod,
    'aria-label': ariaLabelAttribute,
    role,
    tabIndex,
    onKeyDown,
    onFocus,
    onBlur,
    ...others
  } = propsWithoutRef;

  const items = useMemo(() => {
    if (data && data.length > 0) return data;
    if (count != null || (step != null && min != null && max != null)) {
      return generateItems(count, min, max, step, precision);
    }
    return [];
  }, [data, count, min, max, step, precision]);

  const [_value, handleChange] = useUncontrolled({
    value,
    defaultValue: defaultValue ?? items[0]?.value,
    finalValue: items[0]?.value,
    onChange,
  });

  const getStyles = useStyles<LensSelectFactory>({
    name: 'LensSelect',
    props,
    classes,
    className,
    style,
    classNames,
    styles,
    unstyled,
    vars,
    varsResolver,
  });

  const responsiveClassName = useRandomClassName();

  const internalTrackRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const mergedRootRef = useMergedRef(ref, rootRef);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const closed = useMemo(() => items.map(() => 0), [items]);
  const [pointerFactors, setPointerFactors] = useState(closed);
  const [isHovering, setIsHovering] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);

  const activeIndex = useMemo(
    () => items.findIndex((item: LensSelectItem) => item.value === _value),
    [items, _value]
  );

  // Base id for the option elements. The listbox points at the active one through
  // `aria-activedescendant`: without it, arrow-key navigation moves the selection visually but no
  // screen reader announces which option is active. The items themselves must NOT be focusable —
  // focus stays on the listbox, which is what owns `tabIndex` and `onKeyDown`.
  //
  // React's `useId` rather than Mantine's: the latter assigns its final id inside an effect, which
  // costs an extra render of every item on mount (caught by the `renderItem` call-count test).
  const baseId = useId();
  const getOptionId = (index: number) => `${baseId}-option-${index}`;

  const isHoriz = orientation === 'horizontal';
  const range = lensRange ?? 3;
  // Room on each side of a fully magnified item, as a share of `itemSize`
  const maxRoom = expandOnHover && withScale ? Math.max(0, ((magnification ?? 2) - 1) / 2) : 0;

  const isHoverMode = selectionMode === 'hover';
  const autoSelectOnHover = isHoverMode && !withWheel;
  // With the wheel the lens stays on the selected item while the pointer is on the row
  const wheelHovering = isHoverMode && withWheel;

  // Compute scale factors centered on a specific item index (wheel and keyboard)
  const computeIndexBasedFactors = useCallback(
    (centerIndex: number) =>
      items.map((_item: LensSelectItem, i: number) =>
        computeLensFactor(Math.abs(i - centerIndex), range)
      ),
    [items, range]
  );

  // Hover takes precedence. When the pointer leaves, follow the current selection again.
  const selectionLens = activeIndex >= 0 && (isHovering ? wheelHovering : keyboardFocus);
  const scaleFactors = useMemo(
    () => (selectionLens ? computeIndexBasedFactors(activeIndex) : pointerFactors),
    [selectionLens, computeIndexBasedFactors, activeIndex, pointerFactors]
  );
  const openRooms = useMemo(
    () => (maxRoom > 0 ? closed.map((_, i) => maxRoom * (scaleFactors[i] ?? 0)) : null),
    [closed, maxRoom, scaleFactors]
  );
  // The same array while no room opens, so the indicator has nothing to measure
  const rooms = openRooms ?? closed;
  const lensActive = isHovering || selectionLens;

  const selectValue = useCallback(
    (nextValue: string | number) => {
      if (nextValue !== _value) {
        handleChange(nextValue);
      }
    },
    [_value, handleChange]
  );

  // Kept from when the lens opens to when it closes: the row is probed once in between
  const lensRef = useRef<{
    probe: LensProbe;
    size: number;
    at: number;
    largest: number;
  } | null>(null);

  const touchRef = useRef({
    time: -Infinity,
    index: -1,
    startX: 0,
    startY: 0,
    moved: false,
    // From where the finger is to the same place of the closed row
    offset: 0,
  });

  /**
   * Opens the lens at a position in the window. A mouse stays still while the row moves under it, so
   * the lens is on what ends up there; a finger enlarges the item it touched, also in a row that is
   * open already.
   * Returns the index of the item the lens is on, -1 when it reaches none.
   */
  const moveLens = useCallback(
    (position: number, from: 'mouse' | 'touchmove' | { touched: number }): number => {
      const track = internalTrackRef.current;
      const nodes = items.map((_item: LensSelectItem, i: number) => itemRefs.current[i]);
      if (!track || nodes.length === 0 || nodes.some((node) => !node)) {
        return -1;
      }

      const elements = { track, items: nodes as HTMLElement[], vertical: !isHoriz };
      const rect = elements.items[0].getBoundingClientRect();
      const size = isHoriz ? rect.width : rect.height;
      let lens = lensRef.current;
      if (lens?.probe.shifts.length !== nodes.length || Math.abs(lens.size - size) >= 0.5) {
        const baseItemSize = getBaseValue(itemSize);
        const fallbackSize = typeof baseItemSize === 'number' ? baseItemSize : 24;
        lens = { probe: probeLensRow(elements, fallbackSize), size, at: NaN, largest: -1 };
        lensRef.current = lens;
      }
      const { row, direction, moved } = readLensRow(elements, lens.probe, {
        lensRange: range,
        room: maxRoom,
      });
      const touch = from !== 'mouse';
      if (typeof from === 'object') {
        const index =
          from.touched >= 0 ? from.touched : closestItem(elements.items, position, !isHoriz);
        // As far from the center of the item as in the closed row, where it is not magnified
        const distance = position * direction - row.centers[index] - moved[index];
        const magnified = readMagnification(elements.items[index], !isHoriz);
        touchRef.current.offset = moved[index] + distance - distance / magnified;
      }
      const pointer = position * direction - (touch ? touchRef.current.offset : 0);

      // While the row opens the browser repeats the last mouse event, and reading a moving row is
      // exact to a fraction of a pixel only: the same place must not start the transition again.
      const fromRow = pointer - row.centers[0];
      if (maxRoom === 0 || !(Math.abs(fromRow - lens.at) < 0.5)) {
        const factors = touch ? lensOver(row, pointer) : lensUnder(row, pointer);
        const most = Math.max(...factors);
        lens.at = fromRow;
        lens.largest = most > 0 ? factors.indexOf(most) : -1;
        setPointerFactors(factors);
      }
      setIsHovering(true);

      if (touch) {
        const distances = row.centers.map((center) => Math.abs(center - pointer));
        return distances.indexOf(Math.min(...distances));
      }
      return lens.largest;
    },
    [items, itemSize, isHoriz, range, maxRoom]
  );

  const closeLens = useCallback(() => {
    lensRef.current = null;
    setPointerFactors(closed);
    setIsHovering(false);
  }, [closed]);

  const isAfterTouch = () => Date.now() - touchRef.current.time < TOUCH_MOUSE_DELAY;

  const indexOfOption = (target: EventTarget) =>
    itemRefs.current.findIndex((node) => node?.contains(target as Node));

  const handleMouseMove = (event: React.MouseEvent) => {
    if (isAfterTouch()) {
      return;
    }
    if (wheelHovering) {
      setIsHovering(true);
      return;
    }
    const index = moveLens(isHoriz ? event.clientX : event.clientY, 'mouse');
    if (autoSelectOnHover && index >= 0) {
      selectValue(items[index].value);
    }
  };

  const handleTouch = (event: React.TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    const isStart = event.type === 'touchstart';
    const state = touchRef.current;
    if (isStart) {
      Object.assign(state, { startX: touch.clientX, startY: touch.clientY, moved: false });
    }
    state.time = Date.now();
    if (wheelHovering) {
      return;
    }
    state.index = moveLens(
      isHoriz ? touch.clientX : touch.clientY,
      isStart ? { touched: indexOfOption(event.target) } : 'touchmove'
    );

    // A finger that scrolls the page moves across the row: only one that follows it chooses
    const alongX = Math.abs(touch.clientX - state.startX);
    const alongY = Math.abs(touch.clientY - state.startY);
    if (!isStart && (isHoriz ? alongX >= alongY : alongY >= alongX)) {
      state.moved = true;
      if (autoSelectOnHover && state.index >= 0) {
        selectValue(items[state.index].value);
      }
    }
  };

  const handleTouchEnd = () => {
    const state = touchRef.current;
    state.time = Date.now();
    if (autoSelectOnHover && !state.moved && state.index >= 0) {
      selectValue(items[state.index].value);
    }
    closeLens();
  };

  const handleTouchCancel = () => {
    Object.assign(touchRef.current, { time: Date.now(), index: -1 });
    closeLens();
  };

  const handleClick = (event: React.MouseEvent) => {
    if (selectionMode !== 'click') {
      return;
    }
    // The row moved under the finger, so what is there now may not be the item it touched
    const index = isAfterTouch() ? touchRef.current.index : indexOfOption(event.target);
    if (items[index]) {
      selectValue(items[index].value);
    }
  };

  /** Selects the item at an index, inside the row or around it, and returns the index it chose. */
  const navigateTo = useCallback(
    (index: number) => {
      const target = loop
        ? ((index % items.length) + items.length) % items.length
        : clamp(index, 0, items.length - 1);
      if (items[target]) {
        selectValue(items[target].value);
      }
      return target;
    },
    [items, loop, selectValue]
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) {
      return;
    }

    const isRtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const [back, forward] = isRtl ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
    const targets: Record<string, number> = {
      [isHoriz ? back : 'ArrowUp']: activeIndex - 1,
      [isHoriz ? forward : 'ArrowDown']: activeIndex + 1,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key in targets) {
      event.preventDefault();
      navigateTo(targets[event.key]);
      setKeyboardFocus(true);
    }
  };

  // Wheel navigation — same pattern as DepthSelect: simple deltaY + cooldown
  const stepRef = useRef<(step: number) => void>(() => {});
  stepRef.current = (step) =>
    setPointerFactors(computeIndexBasedFactors(navigateTo(activeIndex + step)));

  useEffect(() => {
    const node = rootRef.current;
    if (!node || !withWheel) {
      return;
    }

    let cooldown = false;
    const duration = transitionDuration || 200;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (cooldown || Math.abs(event.deltaY) < 5) {
        return;
      }
      cooldown = true;
      stepRef.current(event.deltaY > 0 ? 1 : -1);
      setTimeout(() => {
        cooldown = false;
      }, duration);
    };

    node.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', handleWheel);
    };
  }, [withWheel, transitionDuration]);

  // The margins the items have from the caller, before the first room is added to them
  useIsomorphicEffect(() => {
    if (openRooms) {
      readRooms(
        itemRefs.current.filter((node) => node !== null),
        !isHoriz
      );
    }
  }, [openRooms, isHoriz]);

  useIsomorphicEffect(() => {
    if (rootRef.current && transitionDuration) {
      startPendingTransitions(rootRef.current);
    }
  }, [scaleFactors, transitionDuration]);

  const getContentStyle = useCallback(
    (index: number): React.CSSProperties => {
      const factor = scaleFactors[index] ?? 0;
      const mag = magnification ?? 2;
      const styleObj: React.CSSProperties = {
        willChange: lensActive ? 'transform, opacity, filter' : 'auto',
      };

      if (withScale) {
        const scale = 1 + (mag - 1) * factor;
        styleObj.transform = `scale(${scale})`;
      }

      if (withOpacity) {
        const [minO, maxO] = opacityRange ?? [0.4, 1];
        styleObj.opacity = lensActive ? minO + (maxO - minO) * factor : 1;
      }

      if (withBlur) {
        const [minB, maxB] = blurRange ?? [0, 3];
        const blur = lensActive ? maxB - (maxB - minB) * factor : 0;
        styleObj.filter = `blur(${blur}px)`;
      }

      return styleObj;
    },
    [
      scaleFactors,
      magnification,
      withScale,
      withOpacity,
      withBlur,
      opacityRange,
      blurRange,
      lensActive,
    ]
  );

  const isPillMode = !renderItem && items.every((item: LensSelectItem) => item.view == null);

  const contextValue = useMemo(
    () => ({
      getStyles,
      items,
      activeValue: _value,
      orientation: orientation ?? 'horizontal',
      rooms,
      expands: maxRoom > 0,
      isPillMode,
      trackRef: internalTrackRef,
      itemRefs,
    }),
    [getStyles, items, _value, orientation, rooms, maxRoom, isPillMode, itemRefs]
  );

  return (
    <LensSelectProvider value={contextValue}>
      <LensSelectMediaVariables
        itemSize={itemSize}
        gap={gap}
        pillHeight={_pillHeight}
        pillWidth={_pillWidth}
        selector={`.${responsiveClassName}`}
      />
      <Box
        ref={mergedRootRef}
        {...getStyles('root', { className: responsiveClassName })}
        {...others}
        mod={[{ orientation }, mod]}
        data-variant={variant}
        role={role ?? 'listbox'}
        aria-label={ariaLabelAttribute ?? ariaLabel}
        aria-orientation={orientation}
        aria-activedescendant={activeIndex >= 0 ? getOptionId(activeIndex) : undefined}
        tabIndex={tabIndex ?? 0}
        onFocus={(event) => {
          onFocus?.(event);
          setKeyboardFocus(isFocusVisible(event.currentTarget));
        }}
        onBlur={(event) => {
          onBlur?.(event);
          setKeyboardFocus(false);
        }}
        onKeyDown={handleKeyDown}
      >
        <Box
          ref={internalTrackRef}
          {...getStyles('track')}
          mod={{ orientation }}
          onMouseMove={handleMouseMove}
          onMouseLeave={closeLens}
          onTouchStart={handleTouch}
          onTouchMove={handleTouch}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
          onClick={handleClick}
        >
          {items.map((item: LensSelectItem, index: number) => {
            const isActive = item.value === _value;
            const factor = scaleFactors[index] ?? 0;
            const isPill = item.view == null && !renderItem;

            return (
              // The options are intentionally not focusable: this is the `aria-activedescendant`
              // listbox pattern, where focus stays on the listbox and the active option is
              // advertised by id. Adding tabIndex here, as the rule suggests, would add one extra
              // tab stop per option — five in a default LensSelect.
              // oxlint-disable-next-line jsx-a11y/interactive-supports-focus
              <Box
                key={item.value}
                ref={(el: HTMLDivElement | null) => {
                  itemRefs.current[index] = el;
                }}
                {...getStyles('item', {
                  // In the module and not in `getStyles`, so the room opens with `unstyled` too
                  className: rooms[index] > 0 ? classes.room : undefined,
                  style: rooms[index] > 0 ? { '--ls-room': rooms[index] } : undefined,
                })}
                id={getOptionId(index)}
                role="option"
                aria-label={isPill ? String(item.value) : undefined}
                aria-selected={isActive}
                data-active={isActive || undefined}
                data-pill={isPill || undefined}
                data-index={index}
              >
                <Box {...getStyles('itemContent', { style: getContentStyle(index) })}>
                  {renderItem
                    ? renderItem(item, {
                        active: isActive,
                        scale: withScale ? 1 + ((magnification ?? 2) - 1) * factor : 1,
                        hovered: factor > 0,
                      })
                    : (item.view ?? (
                        <Box
                          {...getStyles('itemPill')}
                          data-active={isActive || undefined}
                          data-hovered={!isActive && factor > 0 ? true : undefined}
                        />
                      ))}
                </Box>
              </Box>
            );
          })}
        </Box>
        {withIndicator && <LensSelectIndicator {...indicatorProps} />}
        {children}
      </Box>
    </LensSelectProvider>
  );
});

LensSelect.classes = classes;
LensSelect.displayName = 'LensSelect';
LensSelect.Indicator = LensSelectIndicator;
