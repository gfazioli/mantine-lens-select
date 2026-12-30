import {
  Box,
  BoxProps,
  factory,
  Factory,
  getThemeColor,
  StylesApiProps,
  useDirection,
  useMantineTheme,
  useProps,
  type MantineColor,
} from '@mantine/core';
import { useIsomorphicEffect } from '@mantine/hooks';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readAnchor, roomShift, type LensAnchor } from './lens-row';
import { useLensSelectContext } from './LensSelect.context';

export type LensSelectIndicatorVariant = 'default' | 'outline';

export interface LensSelectIndicatorProps
  extends BoxProps, StylesApiProps<LensSelectIndicatorFactory> {
  /** Indicator variant, `'default'` renders a filled dot, `'outline'` renders a circle border */
  variant?: LensSelectIndicatorVariant;

  /** Color of the indicator, uses theme primary by default */
  color?: MantineColor;

  /** Diameter of the indicator dot in px, `6` by default */
  size?: number;

  /** Distance between the indicator and the pills in px, `16` by default */
  offset?: number;

  /** Custom indicator content. If not provided, a default dot is rendered. */
  children?: React.ReactNode;
}

export type LensSelectIndicatorFactory = Factory<{
  props: LensSelectIndicatorProps;
  ref: HTMLDivElement;
  stylesNames: 'indicator';
  variant: LensSelectIndicatorVariant;
}>;

const defaultProps: Partial<LensSelectIndicatorProps> = {
  variant: 'default',
  size: 6,
  offset: 16,
};

export const LensSelectIndicator = factory<LensSelectIndicatorFactory>((_props) => {
  const props = useProps('LensSelectIndicator', defaultProps, _props);
  const { ref, ...propsWithoutRef } = props as typeof props & { ref?: React.Ref<HTMLDivElement> };
  const { children, variant, color, size, offset, className, style, ...others } = propsWithoutRef;

  const theme = useMantineTheme();
  const ctx = useLensSelectContext();

  const activeIndex = useMemo(
    () => ctx.items.findIndex((item) => item.value === ctx.activeValue),
    [ctx.items, ctx.activeValue]
  );

  const isVertical = ctx.orientation === 'vertical';

  // Where the active item is with no room open in the row. The room is added in the style, so the
  // indicator moves in the same transition as the items instead of running after them.
  const [anchor, setAnchor] = useState<LensAnchor>({ offset: 0, shift: 0 });
  const { trackRef, itemRefs, items, rooms, expands } = ctx;
  const { dir } = useDirection();
  const [isRtl, setIsRtl] = useState(dir === 'rtl');

  const measure = useCallback(() => {
    const track = trackRef.current;
    const root = track?.parentElement;
    const nodes = itemRefs.current.slice(0, items.length).filter((node) => node !== null);
    const item = nodes[activeIndex];
    if (!track || !root || !item) {
      return;
    }
    setIsRtl(getComputedStyle(root).direction === 'rtl');
    const next = readAnchor({ root, track, item, vertical: isVertical }, nodes, expands);
    // A moving row is read to a fraction of a pixel: a new value would start the transition again.
    // Written so that `NaN` keeps the current one, or measuring after a render would never end.
    setAnchor((current) =>
      Math.abs(current.offset - next.offset) >= 0.5 || Math.abs(current.shift - next.shift) >= 0.01
        ? next
        : current
    );
  }, [activeIndex, isVertical, expands, items, trackRef, itemRefs]);

  // After every render of a closed row, since a gap or a direction can change with no other sign.
  // While it is open only another item has to be measured.
  const isOpen = rooms.some((room) => room > 0);
  const measuredRef = useRef<() => void>(null);
  useIsomorphicEffect(() => {
    if (!isOpen || measuredRef.current !== measure) {
      measuredRef.current = measure;
      measure();
    }
  });

  useEffect(() => {
    const track = trackRef.current;
    if (!track?.parentElement) {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    observer.observe(track.parentElement);
    const side = isVertical ? 'margin-top' : 'margin-left';
    const handleEnd = (event: TransitionEvent) => event.propertyName === side && measure();
    track.addEventListener('transitionend', handleEnd);
    // A gap that changes at a breakpoint moves the items of a row that keeps its size
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      track.removeEventListener('transitionend', handleEnd);
    };
  }, [measure, isVertical, trackRef]);

  if (activeIndex < 0) {
    return null;
  }

  const room = roomShift(rooms, activeIndex, anchor.shift);
  const direction = isRtl && !isVertical ? -1 : 1;
  const offsetToItem = `calc((${anchor.offset}px + var(--ls-item-size, 24px) * ${room}) * ${direction})`;
  const sizePx = `${size}px`;
  const offsetPx = `${offset}px`;
  const resolvedColor = color ? getThemeColor(color, theme) : undefined;

  const indicatorStyle: React.CSSProperties = {
    '--ls-indicator-size': sizePx,
    '--ls-indicator-offset': offsetPx,
    ...(resolvedColor ? { '--ls-indicator-color': resolvedColor } : {}),
    transform: `translate${isVertical ? 'Y' : 'X'}(${offsetToItem})`,
  } as React.CSSProperties;

  return (
    <Box
      ref={ref}
      {...ctx.getStyles('indicator', { className, style: [style, indicatorStyle] })}
      {...others}
      data-orientation={ctx.orientation}
      data-variant={variant}
      data-active-index={activeIndex}
    >
      {children ?? <span />}
    </Box>
  );
});

LensSelectIndicator.displayName = 'LensSelectIndicator';
