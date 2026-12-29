/** Pixel measurements are logical pixels. Percentages use the parent's content box. */
export type Length = number | `${number}%`;
export type Alignment = 'start' | 'flex-start' | 'center' | 'end' | 'flex-end';
export type Justify = Alignment | 'space-between' | 'space-around' | 'space-evenly';
export type Align = Alignment | 'stretch';

export interface LayoutStyle {
  width?: Length;
  height?: Length;
  minWidth?: Length;
  minHeight?: Length;
  maxWidth?: Length;
  maxHeight?: Length;
  /** Single flex line. Defaults to a vertical column with stretched children. */
  flexDirection?: 'row' | 'column';
  justifyContent?: Justify;
  alignItems?: Align;
  alignSelf?: Align | 'auto';
  flexBasis?: Length | 'auto';
  /** Relative share of remaining main-axis space. Defaults to 0. */
  flexGrow?: number;
  /** Multiplied by the starting main-axis size on overflow. Defaults to 1. */
  flexShrink?: number;
  gap?: number;
  padding?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  margin?: number;
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
  /** Absolute children are excluded from flow. Offsets use the parent's content box. */
  position?: 'relative' | 'absolute';
  left?: Length;
  top?: Length;
  right?: Length;
  bottom?: Length;
}

export interface LayoutNode {
  style?: LayoutStyle;
  children?: readonly LayoutNode[];
  /** Intrinsic content size, before padding. Can be called again after flex sizing. */
  measure?: (maxWidth: number) => { width: number; height: number };
}

export interface LayoutBox {
  /** Origin relative to the top left corner of the parent, before painting transforms. */
  x: number;
  y: number;
  /** Outer dimensions, including padding and excluding margin. */
  width: number;
  height: number;
  /** Same order and length as the input, including absolute children. */
  children: LayoutBox[];
}

const horizontal = {
  size: 'width',
  min: 'minWidth',
  max: 'maxWidth',
  position: 'x',
  start: 'left',
  end: 'right',
  padStart: 'paddingLeft',
  padEnd: 'paddingRight',
  marginStart: 'marginLeft',
  marginEnd: 'marginRight',
  direction: 'row',
} as const;
const vertical = {
  size: 'height',
  min: 'minHeight',
  max: 'maxHeight',
  position: 'y',
  start: 'top',
  end: 'bottom',
  padStart: 'paddingTop',
  padEnd: 'paddingBottom',
  marginStart: 'marginTop',
  marginEnd: 'marginBottom',
  direction: 'column',
} as const;
type Axis = typeof horizontal | typeof vertical;

function finite(value: number, name: string, allowNegative = false) {
  if (!Number.isFinite(value) || (!allowNegative && value < 0)) throw new RangeError('Invalid ' + name);
  return value;
}
function length(
  value: Length | undefined,
  parent: number | undefined,
  allowNegative = false
): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'number') return finite(value, 'length', allowNegative);
  if (typeof value !== 'string' || !value.endsWith('%') || !value.slice(0, -1).trim())
    throw new RangeError('Invalid percentage');
  const fraction = finite(Number(value.slice(0, -1)), 'percentage', allowNegative) / 100;
  // Percentage heights have no reference during content sizing. Resolve them on placement.
  return parent === undefined ? undefined : parent * fraction;
}
function before(s: LayoutStyle, axis: Axis) {
  return finite(s[axis.padStart] ?? s.padding ?? 0, 'padding');
}
function padding(s: LayoutStyle, axis: Axis) {
  return before(s, axis) + finite(s[axis.padEnd] ?? s.padding ?? 0, 'padding');
}
function margin(s: LayoutStyle, axis: Axis) {
  const start = finite(s[axis.marginStart] ?? s.margin ?? 0, 'margin', true);
  const end = finite(s[axis.marginEnd] ?? s.margin ?? 0, 'margin', true);
  return { start, end };
}
function isMainAxis(s: LayoutStyle, axis: Axis) {
  return (s.flexDirection ?? 'column') === axis.direction;
}
function clamp(size: number, min: number, max: number) {
  return Math.max(min, Math.min(size, max));
}

// Scratch state is scoped to one pass, so edits and font changes need no invalidation API.
interface Entry {
  style: LayoutStyle;
  box: LayoutBox;
  measure?: LayoutNode['measure'];
  measurement?: { limit: number; width: number; height: number };
  naturalWidth?: { limit: number; size: number };
  naturalHeight?: number;
  children: Entry[];
}
function prepare(node: LayoutNode, ancestors: Set<LayoutNode>): Entry {
  if (ancestors.has(node)) throw new TypeError('Circular layout tree');
  ancestors.add(node);
  const children = node.children?.map((child) => prepare(child, ancestors)) ?? [];
  ancestors.delete(node);
  const box = { x: 0, y: 0, width: 0, height: 0, children: children.map((child) => child.box) };
  return { style: node.style ?? {}, measure: node.measure, children, box };
}
function contentSize(item: Entry, axis: Axis, limit: number) {
  const w = Math.max(0, (axis === horizontal ? limit : item.box.width) - padding(item.style, horizontal));
  if (item.measure) {
    if (item.measurement?.limit !== w) {
      const result = item.measure(w);
      item.measurement = {
        limit: w,
        width: finite(result.width, 'measured width'),
        height: finite(result.height, 'measured height'),
      };
    }
    return item.measurement[axis.size];
  }
  const isMain = isMainAxis(item.style, axis);
  const gap = finite(item.style.gap ?? 0, 'gap');
  let result = 0;
  let count = 0;
  for (const child of item.children) {
    const s = child.style;
    if (s.position === 'absolute') continue;
    const { start, end } = margin(s, axis);
    const reference = axis === horizontal ? w : undefined;
    const spec =
      isMain && s.flexBasis !== undefined && s.flexBasis !== 'auto' ? s.flexBasis : s[axis.size];
    const min = length(s[axis.min], reference) ?? 0;
    const max = length(s[axis.max], reference) ?? Infinity;
    const available = Math.max(0, w - start - end);
    const basis = length(spec, reference) ?? natural(child, axis, clamp(available, min, max));
    const size = clamp(basis, min, max) + start + end;
    result = isMain ? result + size + (count ? gap : 0) : Math.max(result, size);
    count++;
  }
  return result;
}

function natural(item: Entry, axis: Axis, limit: number): number {
  if (axis === horizontal && item.naturalWidth?.limit === limit) return item.naturalWidth.size;
  if (axis === vertical && item.naturalHeight !== undefined) return item.naturalHeight;
  const size = padding(item.style, axis) + contentSize(item, axis, limit);
  if (axis === horizontal) item.naturalWidth = { limit, size };
  else item.naturalHeight = size;
  return size;
}

interface Track {
  item: Entry;
  start: number;
  end: number;
  min: number;
  max: number;
  size: number;
  offset: number;
  weight: number;
}

// When a bound is reached, distribute its unused share among unfrozen siblings.
function distribute(tracks: Track[], free: number) {
  if (!free) return 0;
  const growing = free > 0;
  for (const t of tracks) {
    const s = t.item.style;
    t.weight = growing
      ? finite(s.flexGrow ?? 0, 'flexGrow')
      : finite(s.flexShrink ?? 1, 'flexShrink') * t.size;
  }
  while (Math.abs(free) > 1e-9) {
    const total = tracks.reduce((n, t) => n + t.weight, 0);
    if (!total) break;
    const unit = free / total;
    let frozen = false;
    for (const t of tracks) {
      if (!t.weight) continue;
      const bound = growing ? t.max : t.min;
      const next = t.size + unit * t.weight;
      if (growing ? next > bound : next < bound) {
        free -= bound - t.size;
        t.size = bound;
        t.weight = 0;
        frozen = true;
      }
    }
    if (!frozen) {
      for (const t of tracks) t.size += unit * t.weight;
      return 0;
    }
  }
  return free;
}
function shift(alignment: Justify | Align | undefined, free: number) {
  if (alignment === 'center') return free / 2;
  if (alignment === 'end' || alignment === 'flex-end') return free;
  return 0;
}

function place(parent: Entry, axis: Axis) {
  if (!parent.children.length) return;
  const s = parent.style;
  const origin = before(s, axis);
  const span = Math.max(0, parent.box[axis.size] - padding(s, axis));
  const isMain = isMainAxis(s, axis);
  const tracks: Track[] = [];
  let free = span;
  for (const item of parent.children) {
    const child = item.style;
    const { start, end } = margin(child, axis);
    const min = length(child[axis.min], span) ?? 0;
    const max = length(child[axis.max], span) ?? Infinity;
    const lead = length(child[axis.start], span, true);
    const trail = length(child[axis.end], span, true);
    const absolute = child.position === 'absolute';
    const alignment =
      child.alignSelf && child.alignSelf !== 'auto' ? child.alignSelf : s.alignItems ?? 'stretch';
    const offset = lead ?? -(trail ?? 0);
    const remaining = Math.max(0, span - start - end - (absolute ? (lead ?? 0) + (trail ?? 0) : 0));
    const stretch = absolute ? lead !== undefined && trail !== undefined : !isMain && alignment === 'stretch';
    const spec =
      !absolute && isMain && child.flexBasis !== undefined && child.flexBasis !== 'auto'
        ? child.flexBasis
        : child[axis.size];
    const size = clamp(
      length(spec, span) ?? (stretch ? remaining : natural(item, axis, clamp(remaining, min, max))),
      min,
      max
    );
    if (absolute) {
      item.box[axis.size] = size;
      item.box[axis.position] =
        origin +
        (lead === undefined && trail !== undefined ? span - trail - end - size : start + (lead ?? 0));
    } else if (isMain) {
      tracks.push({ item, start, end, min, max, size, offset, weight: 0 });
      free -= start + end + size;
    } else {
      item.box[axis.size] = size;
      item.box[axis.position] = origin + start + offset + shift(alignment, span - start - end - size);
    }
  }
  const count = tracks.length;
  if (count) {
    let gap = finite(s.gap ?? 0, 'gap');
    const space = distribute(tracks, free - gap * (count - 1));
    let cursor = origin + shift(s.justifyContent, space);
    if (space > 0) {
      const justify = s.justifyContent;
      if (justify === 'space-between' && count > 1) gap += space / (count - 1);
      if (justify === 'space-around' || justify === 'space-evenly') {
        const extra = space / (justify === 'space-around' ? count : count + 1);
        gap += extra;
        cursor += justify === 'space-around' ? extra / 2 : extra;
      }
    }
    for (const track of tracks) {
      track.item.box[axis.position] = cursor + track.start + track.offset;
      track.item.box[axis.size] = track.size;
      cursor += track.start + track.size + track.end + gap;
    }
  }
  for (const child of parent.children) place(child, axis);
}

/** Layout one flex line per container. The viewport always fixes the outer root box. */
export function layout(root: LayoutNode, width: number, height: number): LayoutBox {
  const item = prepare(root, new Set());
  item.box.width = finite(width, 'viewport width');
  item.box.height = finite(height, 'viewport height');
  // Resolve every width before asking measured leaves for their wrapped heights.
  place(item, horizontal);
  place(item, vertical);
  return item.box;
}
