// Points or sprites: one billboard collection per family, so the whole family is one draw command
// whatever its colours — a billboard's colour, size and visibility are vertex attributes of the
// collection's batch, not separate primitives.
//
// Positions blend every tick; colour, size and visibility switch at the crossing. That split is the
// one assumption the vendored renderer makes about meaning, and it is what makes motion smooth.

import type { Cartesian3, Color, NearFarScalar } from "@cesium/core";
import type { BillboardCollection, LabelCollection, Scene } from "@cesium/engine";
import type { CesiumRuntime } from "../../core/src/module-host.ts";
import { isNdArray, type NdArray } from "../../core/src/codec.ts";
import type { WindowInfo } from "../../core/src/windows.ts";
import { at, knob, type Knob, type Slice } from "./knobs.ts";
import { BLACK, colorOf, WHITE } from "./paint.ts";
import type { Placement, Timeline } from "../../core/src/windows.ts";
import { markerSprite } from "./sprites.ts";

/** Where a label sits against the point the family draws it at. */
export type HorizontalAlign = "left" | "center" | "right";
export type VerticalAlign = "top" | "center" | "bottom" | "baseline";

/** The look one family draws its labels with. Every field an author leaves out keeps the default. */
export interface LabelSpec {
  /** One label per entity. */
  text: string[];
  /** `[horizontal, vertical]`: which point of the text the offset is measured from. */
  align?: [HorizontalAlign, VerticalAlign];
  /** `[x, y]` pixels from the node, y growing downward. */
  offset?: number[];
  /** A CSS font string. */
  font?: string;
  /** The text colour, in the forms a node colour takes. The outline stays black. */
  color?: unknown;
  /** The colour of a box drawn behind the text. No colour draws no box. */
  background?: unknown;
  /** `[near_m, near_scale, far_m, far_scale]`. */
  scaleByDistance?: number[];
  /** `[near_m, near_alpha, far_m, far_alpha]`. */
  fadeByDistance?: number[];
  /** `[near_m, far_m]`: the camera range the label is drawn over. */
  showBetween?: number[];
}

/** A node family as Julia sends it. */
export interface NodeSpec {
  kind: string;
  /** ECEF metres: `3 x N` static for the window, or `3 x N x count` interpolated across it. */
  position: NdArray;
  color?: unknown;
  size?: unknown;
  show?: unknown;
  /** What to draw each entity with: a stock glyph name, an `assets/<mount>/<file>` path, a
   *  `data:` URI, or the owner-namespaced name of a sprite a peer module registered. */
  marker?: string;
  /** One label per entity, drawn beside the marker: plain texts, or texts with a style. */
  label?: string[] | LabelSpec;
  /** `[near_m, near_scale, far_m, far_scale]`: markers stay legible close up and shrink far out. */
  scaleByDistance?: number[];
  /** Which way is up for a marker: upright on the screen (absent), or along the entity's motion. */
  align?: "motion";
}

interface NodeWindow {
  n: number;
  position: Knob;
  color: Knob | null;
  size: Knob | null;
  show: Knob | null;
}

const DEFAULT_SIZE = 10;
/** The default look, which a family that sends plain texts draws with. */
const DEFAULT_LABEL_FONT = "13px sans-serif";
const DEFAULT_LABEL_OFFSET: readonly number[] = [0, -14];

/** What a family's `label` asks for, as one style. An array of texts means the default look. */
const labelStyle = (label: string[] | LabelSpec | undefined): LabelSpec | null =>
  label === undefined ? null : Array.isArray(label) ? { text: label } : label;

/** A style colour, read through the reader a node colour uses, so both take the same forms. */
const styleColor = (raw: unknown, n: number, what: string): Slice | null =>
  knob(raw, { itemLen: 4, n, count: 1, what })?.frame(0) ?? null;

/** A colour's part of the family signature, in whichever form it arrived. */
const colorKey = (raw: unknown): string =>
  isNdArray(raw) ? Array.from(raw.data).join(",") : String(raw ?? "");

/** The texts and every style field, so a restyled family rebuilds its labels. */
const labelSignature = (style: LabelSpec | null): string =>
  style === null ? "" : [
    style.text.join("\u0000"), style.align ?? "", style.offset ?? "", style.font ?? "",
    colorKey(style.color), colorKey(style.background), style.scaleByDistance ?? "",
    style.fadeByDistance ?? "", style.showBetween ?? "",
  ].join("\u0001");

/** A `[near_m, near_value, far_m, far_value]` range, or nothing where none was named. */
const nearFar = (C: CesiumRuntime, range?: number[]): NearFarScalar | undefined =>
  range && range.length === 4
    ? new C.NearFarScalar(range[0], range[1], range[2], range[3])
    : undefined;

/** Cesium's origin for one alignment name, falling back to the default look's own. */
const horizontalOrigin = (C: CesiumRuntime, name?: HorizontalAlign) =>
  name === "center" ? C.HorizontalOrigin.CENTER :
  name === "right" ? C.HorizontalOrigin.RIGHT :
  C.HorizontalOrigin.LEFT;

const verticalOrigin = (C: CesiumRuntime, name?: VerticalAlign) =>
  name === "top" ? C.VerticalOrigin.TOP :
  name === "center" ? C.VerticalOrigin.CENTER :
  name === "baseline" ? C.VerticalOrigin.BASELINE :
  C.VerticalOrigin.BOTTOM;

/** One node family: the billboards, their live positions, and what each window said about them. */
export class NodeFamily {
  readonly positions: Cartesian3[] = [];
  private billboards: BillboardCollection | null = null;
  private labels: LabelCollection | null = null;
  private readonly timeline: Timeline<NodeWindow>;
  private n = 0;
  /** Whether the markers turn to the direction their entity moves (`align: "motion"`). */
  private alignMotion = false;
  private built = "";
  private scale: NearFarScalar | undefined;
  private readonly scratch: Color;
  /** The direction of motion of one entity, reused across the family as it is written. */
  private readonly axis: Cartesian3;

  readonly kind: string;
  private readonly C: CesiumRuntime;
  private readonly scene: Scene;
  private readonly pickId: (kind: string, idx: number) => object;
  private readonly assetUrl: (path: string) => string | null;

  constructor(
    kind: string,
    C: CesiumRuntime,
    scene: Scene,
    pickId: (kind: string, idx: number) => object,
    assetUrl: (path: string) => string | null,
    timeline: Timeline<NodeWindow>,
  ) {
    this.kind = kind;
    this.C = C;
    this.scene = scene;
    this.pickId = pickId;
    this.assetUrl = assetUrl;
    this.scratch = new C.Color();
    this.axis = new C.Cartesian3();
    this.timeline = timeline;
  }

  /** Take one window's arrays, rebuilding the collection only when the family's shape changed. */
  onWindow(spec: NodeSpec, win: WindowInfo): void {
    const count = win.count;
    const n = spec.position.shape[spec.position.shape.length - 2] ?? 0;
    const w: NodeWindow = {
      n,
      position: knob(spec.position, { itemLen: 3, n, count, what: `${this.kind}.position` })!,
      color: knob(spec.color, { itemLen: 4, n, count, what: `${this.kind}.color` }),
      size: knob(spec.size, { itemLen: 1, n, count, what: `${this.kind}.size` }),
      show: knob(spec.show, { itemLen: 1, n, count, what: `${this.kind}.show` }),
    };
    // The billboards themselves depend only on the family's shape: how many entities, which glyph,
    // and what each is labelled. Everything else is an attribute write on standing primitives.
    const marker = spec.marker ?? "disc";
    const label = labelStyle(spec.label);
    const signature = `${n}|${marker}|${spec.scaleByDistance ?? []}|${labelSignature(label)}`;
    if (signature !== this.built) {
      // Sizes from this window's first keyframe, which is what the marker is born at. A billboard
      // built at one size and written to another draws right either way, but an SVG marker is
      // rasterized once, at the size it was born with — see `build`.
      this.build(n, marker, label, spec.scaleByDistance, w.size?.frame(0) ?? null);
      this.built = signature;
    }
    this.n = n;
    // A family that stops turning its markers stands them upright again. A rebuilt collection
    // already starts upright, so this only touches billboards that outlived the change.
    const alignMotion = spec.align === "motion";
    if (this.alignMotion && !alignMotion && this.billboards) {
      for (let i = 0; i < n; i++) this.billboards.get(i).alignedAxis = this.C.Cartesian3.ZERO;
    }
    this.alignMotion = alignMotion;
    this.timeline.install(w, win);
  }

  /**
   * The collection this family draws through. `size` is the first keyframe's sizes, or null where
   * the window sets none.
   *
   * A billboard is born at the size it will be drawn at, rather than at a placeholder the first
   * keyframe corrects. A raster image would not care — it is uploaded at its own resolution and the
   * quad is scaled — but Cesium rasterizes an SVG at the width and height the billboard carries when
   * the image is assigned, and never again. Born at a placeholder, an SVG marker is a small texture
   * stretched over a larger quad for the rest of its life.
   *
   * Two cases still outgrow their raster, both only for SVG: a `size` that grows over the window,
   * and `scaleByDistance` drawing the marker larger than its base size close up. Give such a family
   * a raster image instead.
   */
  private build(n: number, marker: string, label: LabelSpec | null, scaleByDistance?: number[],
                size: Slice | null = null): void {
    const { C, scene } = this;
    this.destroyPrimitives();
    this.positions.length = 0;
    this.scale = nearFar(C, scaleByDistance);
    const billboards = scene.primitives.add(new C.BillboardCollection({ scene }));
    const image = markerSprite(marker, this.assetUrl);
    for (let i = 0; i < n; i++) {
      const position = new C.Cartesian3();
      this.positions.push(position);
      const px = size ? at(size, i) : DEFAULT_SIZE;
      billboards.add({
        position,
        image,
        // A stock glyph is white, so the billboard's own colour is what tints it and per-entity
        // colour needs no second image. That tint multiplies a supplied image too, which the default
        // white leaves as it was drawn.
        //
        // `size` writes both width and height, so an image is drawn square whatever its own shape.
        width: px, height: px,
        scaleByDistance: this.scale,
        id: this.pickId(this.kind, i),
      });
    }
    this.billboards = billboards;
    if (label && label.text.length) this.labels = this.buildLabels(label, n);
  }

  /**
   * One label per entity, in the style the family asked for. A style that names no field draws the
   * look a plain array of texts draws: 13 px sans-serif, white with a black edge, the text hanging
   * to the right of the node with its bottom 14 px above it.
   *
   * Cesium clones every colour, offset and range as it builds a label, so one scratch of each
   * serves the whole family.
   */
  private buildLabels(style: LabelSpec, n: number): LabelCollection {
    const { C, scene } = this;
    const collection = scene.primitives.add(new C.LabelCollection({ scene }));
    const [h, v] = style.align ?? [];
    const offset = style.offset ?? DEFAULT_LABEL_OFFSET;
    const span = style.showBetween;
    const fill = styleColor(style.color, n, `${this.kind}.label.color`);
    const background = style.background === undefined || style.background === null
      ? null
      : styleColor(style.background, n, `${this.kind}.label.background`);
    const shared = {
      font: style.font ?? DEFAULT_LABEL_FONT,
      outlineColor: C.Color.BLACK,
      outlineWidth: 2,
      style: C.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new C.Cartesian2(offset[0], offset[1]),
      horizontalOrigin: horizontalOrigin(C, h),
      verticalOrigin: verticalOrigin(C, v),
      showBackground: background !== null,
      scaleByDistance: nearFar(C, style.scaleByDistance),
      translucencyByDistance: nearFar(C, style.fadeByDistance),
      distanceDisplayCondition: span && span.length === 2
        ? new C.DistanceDisplayCondition(span[0], span[1])
        : undefined,
    };
    const fillScratch = new C.Color();
    const backgroundScratch = new C.Color();
    for (let i = 0; i < n; i++) {
      collection.add({
        ...shared,
        position: this.positions[i],
        text: style.text[i] ?? "",
        fillColor: colorOf(C, fill, i, WHITE, fillScratch),
        backgroundColor: background ? colorOf(C, background, i, BLACK, backgroundScratch) : undefined,
      });
    }
    return collection;
  }

  /** True when this family's positions interpolate rather than stand still for the window. */
  get moving(): boolean {
    return this.timeline.latest?.position.keyframed ?? false;
  }

  /** The pick stamp of entity `idx`, for a module drawing something anchored to it. */
  pickIdAt(idx: number): object | undefined {
    if (idx < 0 || idx >= this.n) return undefined;
    return this.billboards?.get(idx)?.id as object | undefined;
  }

  /**
   * Whether entity `idx` is drawn. Read off the billboard rather than kept beside it, so what an
   * anchored primitive hides with is the mask this family is actually drawing. A billboard is born
   * shown and takes its first mask at the first keyframe.
   */
  shownAt(idx: number): boolean | undefined {
    if (idx < 0 || idx >= this.n) return undefined;
    return this.billboards?.get(idx)?.show ?? true;
  }

  /** Colour, size and visibility at the keyframe `p` names — attribute writes, never a rebuild. */
  onKeyframe(where: Placement | null): void {
    const place = this.timeline.at(where);
    const bb = this.billboards;
    if (!place || !bb) return;
    const { w, k } = place;
    const color = w.color?.frame(k) ?? null;
    const size = w.size?.frame(k) ?? null;
    const show = w.show?.frame(k) ?? null;
    for (let i = 0; i < this.n; i++) {
      const b = bb.get(i);
      b.color = colorOf(this.C, color, i, WHITE, this.scratch);
      const px = size ? at(size, i) : DEFAULT_SIZE;
      b.width = px;
      b.height = px;
      b.show = show ? at(show, i) !== 0 : true;
      if (this.labels) this.labels.get(i).show = b.show;
    }
  }

  /**
   * Blend positions from the keyframe `atA` names toward the one `atB` names — the one knob that
   * interpolates rather than switches. `atB` falls back to `atA` at the run's last frame and for a
   * static family, which have nothing to blend toward.
   */
  onFrame(atA: Placement | null, atB: Placement | null, alpha: number): void {
    const a = this.timeline.at(atA);
    if (!a || !this.billboards) return;
    const b = this.timeline.at(atB) ?? a;
    const pa = a.w.position.frame(a.k);
    const pb = b.w.position.frame(b.k) ?? pa;
    if (!pa || !pb) return;
    const t = 1 - alpha;
    for (let i = 0; i < this.n; i++) {
      const p = this.positions[i];
      p.x = at(pa, i, 0) * t + at(pb, i, 0) * alpha;
      p.y = at(pa, i, 1) * t + at(pb, i, 1) * alpha;
      p.z = at(pa, i, 2) * t + at(pb, i, 2) * alpha;
      // The setter clones into the billboard's own storage and only marks dirty on a real move, so a
      // static family costs a comparison per entity and no upload.
      const bb = this.billboards.get(i);
      bb.position = p;
      if (this.labels) this.labels.get(i).position = p;
      // The marker's top along the direction from one keyframe to the next. Cesium keeps the
      // billboard's up along this axis as the camera sees it, so the heading reads right from any
      // viewpoint. An entity that does not move keeps the axis it had: at the run's last frame
      // `pb` is `pa`, and a turn back to upright there would be a jump.
      if (this.alignMotion) {
        const ax = this.axis;
        ax.x = at(pb, i, 0) - at(pa, i, 0);
        ax.y = at(pb, i, 1) - at(pa, i, 1);
        ax.z = at(pb, i, 2) - at(pa, i, 2);
        const len = this.C.Cartesian3.magnitude(ax);
        if (len > 1e-3) bb.alignedAxis = this.C.Cartesian3.divideByScalar(ax, len, ax);
      }
    }
  }

  private destroyPrimitives(): void {
    for (const prim of [this.billboards, this.labels]) {
      if (prim) {
        try { this.scene.primitives.remove(prim); } catch { /* already gone */ }
      }
    }
    this.billboards = null;
    this.labels = null;
  }

  destroy(): void {
    this.destroyPrimitives();
    this.timeline.clear();
    this.built = "";
  }
}
