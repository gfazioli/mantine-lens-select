import { createSafeContext, type GetStylesApi } from '@mantine/core';
import React from 'react';
import type { LensSelectFactory, LensSelectItem } from './LensSelect';

export type LensSelectOrientation = 'horizontal' | 'vertical';

export interface LensSelectContextValue {
  getStyles: GetStylesApi<LensSelectFactory>;
  items: LensSelectItem[];
  activeValue: string | number | undefined;
  orientation: LensSelectOrientation;
  /** Room open on each side of an item, as a share of `itemSize`, keyed by index */
  rooms: number[];
  /** Whether the row opens room at all, as `expandOnHover` asks */
  expands: boolean;
  /** Whether items are rendered as pills (no custom view) */
  isPillMode: boolean;
  /** Ref to the track element */
  trackRef: React.RefObject<HTMLDivElement | null>;
  /** Refs to each item element */
  itemRefs: React.MutableRefObject<(HTMLDivElement | null)[]>;
}

export const [LensSelectProvider, useLensSelectContext] = createSafeContext<LensSelectContextValue>(
  'LensSelect component was not found in the tree'
);
