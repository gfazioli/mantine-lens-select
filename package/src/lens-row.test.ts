import {
  closestItem,
  computeLensFactor,
  lensOver,
  lensUnder,
  probeLensRow,
  readMagnification,
  readLensRow,
  roomShift,
  type LensRow,
} from './lens-row';

const row = (shift: number, count = 9): LensRow => ({
  sizes: Array(count).fill(36),
  centers: Array.from({ length: count }, (_, i) => 18 + i * 40),
  shifts: Array(count).fill(shift),
  range: 108,
  room: 27,
});

/** Where the items are once their room is open. */
function open({ centers, shifts, room }: LensRow, factors: number[]) {
  const grown = factors.reduce((sum, factor) => sum + 2 * room * factor, 0);
  let before = 0;
  return centers.map((center, i) => {
    const position = center + before + room * factors[i] - shifts[i] * grown;
    before += 2 * room * factors[i];
    return position;
  });
}

const spread = (count = 9): LensRow => ({
  ...row(0, count),
  centers: Array.from({ length: count }, (_, i) => 18 + i * 90),
  shifts: Array.from({ length: count }, (_, i) => i / (count - 1)),
});

describe('lensUnder', () => {
  // This is what makes the first pointer event give the same sizes as every other one there
  it.each([
    ['at the start of the page', row(0)],
    ['centered', row(0.5)],
    ['at the end of the page', row(1)],
    ['spread over a fixed width', spread()],
  ])('gives the sizes the open row gives again, %s', (_, closed) => {
    for (let pointer = 0; pointer <= closed.centers[8]; pointer += 7) {
      const factors = lensUnder(closed, pointer);
      const again = open(closed, factors).map((center) =>
        computeLensFactor(Math.abs(center - pointer), closed.range)
      );
      again.forEach((factor, i) => expect(factor).toBeCloseTo(factors[i], 1));
    }
  });

  it('settles with a short reach and a strong magnification too', () => {
    const closed = { ...row(0.5), range: 36, room: 54 };
    const factors = lensUnder(closed, 137);
    const again = open(closed, factors).map((center) =>
      computeLensFactor(Math.abs(center - 137), closed.range)
    );
    again.forEach((factor, i) => expect(factor).toBeCloseTo(factors[i], 3));
  });

  it('is the plain distance from the pointer when no room opens', () => {
    const closed = { ...row(0.5), room: 0 };
    lensUnder(closed, 100).forEach((factor, i) =>
      expect(factor).toBeCloseTo(computeLensFactor(Math.abs(closed.centers[i] - 100), 108), 4)
    );
  });

  it('handles an empty row and a pointer far from it', () => {
    expect(lensUnder({ ...row(0), sizes: [], centers: [], shifts: [] }, 10)).toEqual([]);
    expect(lensUnder(row(0.5), 5000)).toEqual(Array(9).fill(0));
    expect(lensUnder(row(0.5), -5000)).toEqual(Array(9).fill(0));
  });
});

describe('lensOver', () => {
  it('enlarges the item at that point, wherever the row moves it', () => {
    [0, 0.5, 1].forEach((shift) =>
      row(shift).centers.forEach((center, i) => {
        const factors = lensOver(row(shift), center);
        expect(factors[i]).toBeCloseTo(1, 4);
        expect(Math.max(...factors.filter((_, other) => other !== i))).toBeLessThan(0.5);
      })
    );
  });
});

describe('roomShift', () => {
  it('counts both sides of the items before, one of its own, less what the row goes back', () => {
    expect(roomShift([1, 2, 4], 1, 0)).toBe(4);
    expect(roomShift([1, 2, 4], 1, 0.5)).toBe(-3);
    expect(roomShift([], 0, 0)).toBe(0);
  });
});

describe('reading the row', () => {
  /** A centered row of 60px items 4px apart, with `margins` open, in a page that knows `4rem`. */
  function fakeRow(
    margins: number[],
    { direction = 1, itemSize = '64px', own = 0, scale = 1 } = {}
  ) {
    const style: Record<string, any> = { transition: 'all 1s' };
    style.setProperty = (name: string, value: string) => {
      style[name] = value;
    };
    const added = () => (style.paddingInlineEnd ? parseFloat(itemSize) : 0);
    const content = () => margins.reduce((sum, margin) => sum + 60 + 2 * margin, 4 * 2);
    const left = () => 500 - (content() + added()) / 2;
    const rect = (start: number, width: number) => ({
      left: (direction > 0 ? start : 1000 - start - width) * scale,
      top: 0,
      width: width * scale,
      height: 60 * scale,
    });
    const items = margins.map((margin, i) => ({
      margin: margin + own,
      style: {
        getPropertyValue: (name: string) =>
          name === '--ls-room' ? (margin ? '0.5' : '') : `${own}px`,
        setProperty: () => {},
      },
      getBoundingClientRect: () => {
        const before = margins.slice(0, i).reduce((sum, m) => sum + 64 + 2 * m, 0);
        return rect(left() + before + margin, 60);
      },
    }));
    const track = {
      style,
      get offsetWidth() {
        return content() + added();
      },
      getBoundingClientRect: () => rect(left(), content() + added()),
    };
    jest.spyOn(window, 'getComputedStyle').mockImplementation(
      (node) =>
        ({
          marginLeft: `${(node as unknown as { margin: number }).margin}px`,
          paddingInlineEnd: `${added()}px`,
        }) as CSSStyleDeclaration
    );
    return { track, items, vertical: false } as unknown as Parameters<typeof probeLensRow>[0];
  }

  afterEach(() => jest.restoreAllMocks());

  it('finds the size in px and how the row grows, and leaves no trace', () => {
    const elements = fakeRow([0, 0, 0]);
    const probe = probeLensRow(elements, 24);
    expect(probe.itemSize).toBe(64);
    probe.shifts.forEach((shift) => expect(shift).toBeCloseTo(0.5));
    expect(elements.track.style.paddingInlineEnd).toBeFalsy();
    expect(elements.track.style.transition).toBe('all 1s');
  });

  it('uses the given size where the browser cannot tell', () => {
    expect(probeLensRow(fakeRow([0, 0, 0], { itemSize: '' }), 24).itemSize).toBe(24);
  });

  it.each([1, -1])('reads the closed row in the middle of a transition, direction %s', (way) => {
    const options = { lensRange: 3, room: 0.75 };
    const read = (margins: number[]) => {
      const elements = fakeRow(margins, { direction: way, own: 6 });
      return readLensRow(elements, probeLensRow(elements, 24), options);
    };
    const closed = read([0, 0, 0]);
    const moving = read([3.5, 21, 8.25]);
    expect(closed.direction).toBe(way);
    expect(closed.row.range).toBe(192);
    expect(closed.row.room).toBe(48);
    closed.row.centers.forEach((center, i) => expect(moving.row.centers[i]).toBeCloseTo(center));
    // On the screen the first item goes back by half of what the row grows, less its own room
    closed.moved.forEach((distance) => expect(distance).toBeCloseTo(0));
    expect(moving.moved[0]).toBeCloseTo(3.5 - (3.5 + 21 + 8.25));
  });

  it('gives a size to a row scaled to nothing', () => {
    const elements = fakeRow([0, 0, 0], { scale: 0 });
    const { row } = readLensRow(elements, probeLensRow(elements, 24), { lensRange: 3, room: 1 });
    expect(row.range).toBe(192);
    [...row.centers, ...row.shifts].forEach((value) => expect(value).not.toBeNaN());
  });

  it('tells how much an item is magnified', () => {
    const box = (width: number) => ({ getBoundingClientRect: () => ({ width, height: 0 }) });
    const item = { ...box(36), firstElementChild: box(90) } as unknown as HTMLElement;
    expect(readMagnification(item, false)).toBe(2.5);
    expect(readMagnification(item, true)).toBe(1);
  });

  it.each([
    [100, 0],
    [138, 0],
    [146, 1],
    [900, 2],
  ])('finds the painted item closest to %s', (position, index) => {
    const at = (left: number, right: number) =>
      ({ firstElementChild: { getBoundingClientRect: () => ({ left, right }) } }) as any;
    expect(closestItem([at(50, 140), at(150, 180), at(190, 220)], position, false)).toBe(index);
  });
});
