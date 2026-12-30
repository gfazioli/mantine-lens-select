/**
 * The row along its main axis, in px, as it is with no room open between the items. Positions grow
 * from the first item to the last, in every orientation and direction.
 */
export interface LensRow {
  /** Size of each item */
  sizes: number[];
  /** Center of each item */
  centers: number[];
  /**
   * How far each item goes back for every px the row grows: `0` in a row that starts at a fixed
   * point, `0.5` in a centered one, different for every item when the row cannot grow and the gaps
   * give way.
   */
  shifts: number[];
  /** Distance at which the lens has no more effect */
  range: number;
  /** Room on each side of an item at full magnification */
  room: number;
}

/**
 * Compute a magnification factor using a cosine-based easing.
 * Returns 0 when distance >= maxRange, 1 when distance === 0.
 */
export function computeLensFactor(distance: number, maxRange: number): number {
  if (maxRange <= 0 || distance >= maxRange) {
    return 0;
  }
  if (distance <= 0) {
    return 1;
  }
  // Cosine easing: smooth bell-curve falloff
  return (1 + Math.cos((Math.PI * distance) / maxRange)) / 2;
}

/** The point between `low` and `high` where `isBelow` stops being true. */
function bisect(
  low: number,
  high: number,
  isBelow: (value: number) => boolean,
  steps = 40
): number {
  let from = low;
  let to = high;
  for (let i = 0; i < steps && to - from > 1e-6; i++) {
    const middle = (from + to) / 2;
    if (isBelow(middle)) {
      from = middle;
    } else {
      to = middle;
    }
  }
  return (from + to) / 2;
}

/**
 * The open row with the lens over `at`, a point of the closed one, and where that point ends up.
 *
 * An item's size depends on its distance from the lens, and the distance on the room the items in
 * between have opened. Going outwards from the lens each item only depends on the ones before it, so
 * its distance is one equation with one solution, with no need to try and correct.
 */
function openRow({ sizes, centers, shifts, range, room }: LensRow, at: number, growth: number) {
  const roomAt = (distance: number) => room * computeLensFactor(distance, range);
  const start = (i: number) => centers[i] - sizes[i] / 2;
  const end = (i: number) => centers[i] + sizes[i] / 2;
  const gapAfter = (i: number) => start(i + 1) - end(i) - (shifts[i + 1] - shifts[i]) * growth;

  const distances: number[] = Array(centers.length).fill(0);
  let next = centers.findIndex((_, i) => at <= end(i));
  next = next < 0 ? centers.length : next;
  let previous = next - 1;
  let ahead = 0;
  let behind = 0;

  if (next < centers.length && at >= start(next)) {
    // Inside an item, which covers its own room: the point keeps its place in the enlarged item
    const offset = at - centers[next];
    const stretch = (distance: number) =>
      sizes[next] > 0 ? 1 + (2 * roomAt(distance)) / sizes[next] : 1;
    const distance = bisect(0, Math.abs(offset) * stretch(0), (value) => {
      return value < Math.abs(offset) * stretch(value);
    });
    const half = sizes[next] / 2 + roomAt(distance);
    distances[next] = distance;
    ahead = half - Math.sign(offset) * distance;
    behind = half + Math.sign(offset) * distance;
    ahead += next + 1 < centers.length ? gapAfter(next) : 0;
    behind += previous >= 0 ? gapAfter(previous) : 0;
    next += 1;
  } else {
    // In a gap, or beyond the row
    const gap = previous >= 0 && next < centers.length ? start(next) - end(previous) : 0;
    const give = gap > 0 ? gapAfter(previous) / gap : 1;
    ahead = next < centers.length ? (start(next) - at) * give : 0;
    behind = previous >= 0 ? (at - end(previous)) * give : 0;
  }

  const place = (i: number, edge: number) => {
    const closed = edge + sizes[i] / 2;
    distances[i] =
      closed < range
        ? bisect(closed, closed + room, (value) => value < closed + roomAt(value))
        : closed;
    return distances[i] + roomAt(distances[i]) + sizes[i] / 2;
  };
  for (let i = next; i < centers.length; i++) {
    ahead = place(i, ahead) + (i + 1 < centers.length ? gapAfter(i) : 0);
  }
  for (; previous >= 0; previous--) {
    behind = place(previous, behind) + (previous > 0 ? gapAfter(previous - 1) : 0);
  }

  const factors: number[] = distances.map((distance) => computeLensFactor(distance, range));
  const grown = factors.reduce((sum, factor) => sum + 2 * room * factor, 0);
  const position =
    centers[0] + room * factors[0] - shifts[0] * grown + (at < centers[0] ? -1 : 1) * distances[0];

  return { factors, grown, position };
}

/** Finds how much the row grows when the gaps depend on it; in most rows they don't. */
function withGrowth<T extends { grown: number }>(row: LensRow, open: (growth: number) => T): T {
  if (row.shifts.every((shift) => Math.abs(shift - row.shifts[0]) < 1e-3)) {
    return open(0);
  }
  const most = 2 * row.room * row.centers.length;
  return open(bisect(0, most, (growth) => open(growth).grown > growth, 12));
}

/** The lens over a point of the closed row: what is there is enlarged, wherever the row puts it. */
export function lensOver(row: LensRow, at: number): number[] {
  if (row.centers.length === 0) {
    return [];
  }
  return withGrowth(row, (growth) => openRow(row, at, growth)).factors;
}

/** The lens under a pointer that stays still while the row opens around it. */
export function lensUnder(row: LensRow, pointer: number): number[] {
  const last = row.centers.length - 1;
  if (last < 0) {
    return [];
  }
  // Beyond the reach of the lens nothing opens, so the closed row ends where the open one does
  const from = Math.min(row.centers[0] - row.sizes[0] / 2 - row.range, pointer);
  const to = Math.max(row.centers[last] + row.sizes[last] / 2 + row.range, pointer);
  if (row.room === 0) {
    return lensOver(row, pointer);
  }
  return withGrowth(row, (growth) => {
    const at = bisect(from, to, (value) => openRow(row, value, growth).position < pointer);
    return openRow(row, at, growth);
  }).factors;
}

/** What only a change to the row can tell: read once, when the lens opens. */
export interface LensProbe {
  /** `itemSize` in px at the current breakpoint, whatever its unit */
  itemSize: number;
  shifts: number[];
}

interface LensRowElements {
  track: HTMLElement;
  items: HTMLElement[];
  vertical: boolean;
}

function readAxis({ items, vertical }: LensRowElements) {
  const rects = items.map((item) => item.getBoundingClientRect());
  const sizes = rects.map((rect) => (vertical ? rect.height : rect.width));
  const centers = rects.map((rect, i) => (vertical ? rect.top : rect.left) + sizes[i] / 2);
  // In a right-to-left row the first item is the last one along the axis
  const direction = centers.length > 1 && centers[centers.length - 1] < centers[0] ? -1 : 1;
  return { sizes, centers: centers.map((center) => center * direction), direction };
}

/** How much a transform on an ancestor scales the row, `1` when it scales it to nothing. */
function readScale({ track, vertical }: Pick<LensRowElements, 'track' | 'vertical'>) {
  const rect = track.getBoundingClientRect();
  const scale = vertical ? rect.height / track.offsetHeight : rect.width / track.offsetWidth;
  return scale > 0 && Number.isFinite(scale) && Math.abs(scale - 1) > 0.01 ? scale : 1;
}

/**
 * Makes the row longer by one item, reads it and puts it back before the browser paints. The room
 * goes in the padding because the items' margins may be in the middle of a transition, and in a
 * logical side of it because taking that away leaves a `padding` of the caller as it was.
 * Returns the size of an item, `0` where the browser cannot tell, and how far back each position went.
 */
function growByOne(
  { track, vertical }: Pick<LensRowElements, 'track' | 'vertical'>,
  readPositions: () => number[]
) {
  const side = vertical ? 'paddingBlockEnd' : 'paddingInlineEnd';
  const before = readPositions();
  const inline = track.style[side];
  // The track of the caller may have a transition on every property
  const { transition } = track.style;
  track.style.setProperty('transition', 'none', 'important');
  const padding = parseFloat(getComputedStyle(track)[side]) || 0;
  track.style[side] = `calc(${padding}px + var(--ls-item-size, 24px))`;
  const itemSize = Math.max(0, parseFloat(getComputedStyle(track)[side]) - padding || 0);
  const after = readPositions();
  track.style[side] = inline;
  // Read again, so the padding is back before the transition is
  track.getBoundingClientRect();
  track.style.transition = transition;
  return { itemSize, wentBack: before.map((position, i) => position - after[i]) };
}

export function probeLensRow(elements: LensRowElements, fallbackSize: number): LensProbe {
  const { itemSize, wentBack } = growByOne(elements, () => readAxis(elements).centers);
  const size = itemSize || fallbackSize;
  const growth = size * readScale(elements);
  return { itemSize: size, shifts: wentBack.map((distance) => distance / growth) };
}

/**
 * Reads the row as it is with no room open, at any moment of a transition. `moved` is how far each
 * item is from there on the screen, where a row still has some room open.
 */
export function readLensRow(
  elements: LensRowElements,
  { itemSize, shifts }: LensProbe,
  { lensRange, room }: { lensRange: number; room: number }
) {
  const { sizes, centers, direction } = readAxis(elements);
  const scale = readScale(elements);
  const painted = [...centers];
  if (room > 0) {
    const margins = readRooms(elements.items, elements.vertical).map((margin) => margin * scale);
    const grown = margins.reduce((sum, margin) => sum + 2 * margin, 0);
    let before = 0;
    margins.forEach((margin, i) => {
      centers[i] -= before + margin - shifts[i] * grown;
      before += 2 * margin;
    });
  }
  const row: LensRow = {
    sizes,
    centers,
    shifts,
    range: lensRange * itemSize * scale,
    room: room * itemSize * scale,
  };
  return { row, direction, moved: painted.map((center, i) => center - centers[i]) };
}

/** How much an item is magnified on the screen right now. */
export function readMagnification(item: HTMLElement, vertical: boolean) {
  const side = vertical ? 'height' : 'width';
  const content = (item.firstElementChild ?? item).getBoundingClientRect()[side];
  return content / item.getBoundingClientRect()[side] || 1;
}

/** The item a finger lands closest to, as the items are painted, enlarged or not. */
export function closestItem(items: HTMLElement[], position: number, vertical: boolean) {
  const distances = items.map((item) => {
    const rect = (item.firstElementChild ?? item).getBoundingClientRect();
    const [start, end] = vertical ? [rect.top, rect.bottom] : [rect.left, rect.right];
    return Math.max(start - position, position - end);
  });
  return distances.indexOf(Math.min(...distances));
}

function isMarginMoving(item: HTMLElement) {
  return item
    .getAnimations?.()
    .some((animation) => (animation as CSSTransition).transitionProperty?.startsWith('margin'));
}

/**
 * The room open on each side of the items right now, in px. An item with no room has the margins
 * of the caller, which are noted on it: the room is added to them, and measured from them.
 */
export function readRooms(items: HTMLElement[], vertical: boolean) {
  return items.map((item) => {
    const { marginTop, marginLeft, marginRight, marginBottom } = getComputedStyle(item);
    const [before, after] = vertical ? [marginTop, marginBottom] : [marginLeft, marginRight];
    if (item.style.getPropertyValue('--ls-room') === '' && !isMarginMoving(item)) {
      item.style.setProperty('--ls-margin-before', before);
      item.style.setProperty('--ls-margin-after', after);
      return 0;
    }
    const own = parseFloat(item.style.getPropertyValue('--ls-margin-before')) || 0;
    return (parseFloat(before) || 0) - own;
  });
}

/**
 * How far the center of an item moves when these rooms open: by the room before it, which is both
 * sides of the items that come first and one side of its own, less what the row goes back to grow.
 */
export function roomShift(rooms: number[], index: number, shift: number) {
  const before = rooms.slice(0, index).reduce((sum, room) => sum + 2 * room, rooms[index] ?? 0);
  const grown = rooms.reduce((sum, room) => sum + 2 * room, 0);
  return before - shift * grown;
}

interface IndicatorElements {
  root: HTMLElement;
  track: HTMLElement;
  item: HTMLElement;
  vertical: boolean;
}

/** The center of an item from where the indicator starts, in the px of the row whatever scales it. */
function readCenter({ root, track, item, vertical }: IndicatorElements) {
  const style = getComputedStyle(root);
  const rtl = !vertical && style.direction === 'rtl';
  const side = vertical ? 'Top' : rtl ? 'Right' : 'Left';
  const padding = parseFloat(style[`padding${side}`]) || 0;

  const rootRect = root.getBoundingClientRect();
  const rect = item.getBoundingClientRect();
  const size = vertical ? rect.height : rect.width;
  if (size === 0) {
    // Scaled to nothing, as in a popover about to open: only the layout tells, to a whole pixel
    const start = vertical ? track.offsetTop + item.offsetTop : track.offsetLeft + item.offsetLeft;
    const layoutSize = vertical ? item.offsetHeight : item.offsetWidth;
    return (rtl ? root.clientWidth - start - layoutSize : start) + layoutSize / 2 - padding;
  }
  const border = parseFloat(style[`border${side}Width`]) || 0;
  const start = vertical
    ? rect.top - rootRect.top
    : rtl
      ? rootRect.right - rect.right
      : rect.left - rootRect.left;
  return (start + size / 2) / readScale({ track, vertical }) - border - padding;
}

/** Where the indicator goes for an item of the closed row, and how it follows the row that opens. */
export interface LensAnchor {
  offset: number;
  /** As in `LensRow`, but from the start of the root and not of the page */
  shift: number;
}

export function readAnchor(
  elements: IndicatorElements,
  items: HTMLElement[],
  expands: boolean
): LensAnchor {
  const center = readCenter(elements);
  if (!expands) {
    return { offset: center, shift: 0 };
  }
  const { itemSize, wentBack } = growByOne(elements, () => [readCenter(elements)]);
  const shift = itemSize > 0 ? wentBack[0] / itemSize : 0;
  const rooms = readRooms(items, elements.vertical);
  return { offset: center - roomShift(rooms, items.indexOf(elements.item), shift), shift };
}

/**
 * Starts the transitions the last render created under `node`, in WebKit only. Safari resolves a new
 * transition's start time on its first frame, so one retargeted on every frame, as under a moving
 * pointer, never leaves its first value: the row stands still, then jumps. The other engines advance
 * on their own.
 */
export function startPendingTransitions(node: HTMLElement) {
  if (!navigator.vendor?.startsWith('Apple')) {
    return;
  }
  node.getAnimations?.({ subtree: true }).forEach((animation) => {
    const now = animation.timeline?.currentTime;
    if (
      'transitionProperty' in animation &&
      animation.pending &&
      animation.playState === 'running' &&
      animation.currentTime === 0 &&
      now != null
    ) {
      animation.startTime = now;
    }
  });
}
