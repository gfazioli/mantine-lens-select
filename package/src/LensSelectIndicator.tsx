import {
  Box,
  BoxProps,
  factory,
  Factory,
  getThemeColor,
  StylesApiProps,
  useMantineTheme,
  useProps,
  type MantineColor,
} from '@mantine/core';
import { useIsomorphicEffect } from '@mantine/hooks';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { readRoom } from './lens-row';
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
  const { children, variant, color, size, offset, ...others } = propsWithoutRef;

  const theme = useMantineTheme();
  const ctx = useLensSelectContext();

  const activeIndex = useMemo(
    () => ctx.items.findIndex((item) => item.value === ctx.activeValue),
    [ctx.items, ctx.activeValue]
  );

  const isVertical = ctx.orientation === 'vertical';

  // Where the active item is with no room open in the row. The room is added in the style, so the
  // indicator moves in the same transition as the items instead of running after them.
  const [closedOffset, setClosedOffset] = useState(0);
  const [isRtl, setIsRtl] = useState(false);
  const { trackRef, itemRefs, rooms } = ctx;

  const measure = useCallback(() => {
    const track = trackRef.current;
    const activeItem = itemRefs.current[activeIndex];
    if (!track || !activeItem) {
      return;
    }
    const trackRect = track.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();
    // From where the row starts: its right side when the page reads from right to left
    const rtl = !isVertical && getComputedStyle(track).direction === 'rtl';
    const fromStart = rtl ? trackRect.right - itemRect.right : itemRect.left - trackRect.left;
    const [offset, scale] = isVertical
      ? [itemRect.top - trackRect.top + itemRect.height / 2, trackRect.height / track.offsetHeight]
      : [fromStart + itemRect.width / 2, trackRect.width / track.offsetWidth];
    setIsRtl(rtl);
    const openRoom = itemRefs.current.slice(0, activeIndex + 1).reduce((sum, item, i) => {
      return sum + (item ? readRoom(item, isVertical) * (i < activeIndex ? 2 : 1) : 0);
    }, 0);
    const next = offset / (scale || 1) - openRoom;
    // A moving row is read to a fraction of a pixel: a new value would start the transition again
    setClosedOffset((current) => (Math.abs(current - next) < 0.5 ? current : next));
  }, [activeIndex, isVertical, trackRef, itemRefs]);

  useIsomorphicEffect(measure, [measure, rooms, ctx.items]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    track.addEventListener('transitionend', measure);
    return () => {
      observer.disconnect();
      track.removeEventListener('transitionend', measure);
    };
  }, [measure, trackRef]);

  if (activeIndex < 0) {
    return null;
  }

  const room = rooms.slice(0, activeIndex).reduce((sum, value) => sum + 2 * value, 0);
  const offsetToItem = `calc((${closedOffset}px + var(--ls-item-size, 24px) * ${room + rooms[activeIndex]}) * ${isRtl ? -1 : 1})`;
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
      {...ctx.getStyles('indicator')}
      {...others}
      style={indicatorStyle}
      data-orientation={ctx.orientation}
      data-variant={variant}
      data-active-index={activeIndex}
    >
      {children ?? <span />}
    </Box>
  );
});

LensSelectIndicator.displayName = 'LensSelectIndicator';
