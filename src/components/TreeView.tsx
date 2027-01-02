import React, { useEffect, useMemo, useRef, useState } from 'react';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, ZoomBehavior, ZoomTransform } from 'd3-zoom';
import 'd3-transition';
import { Person, TreeDataset, TreeLayoutMode } from '../types';
import {
  computeQuadrantFromAhnen,
  formatCompactName,
  formatLifespan,
  getInitials,
  getRelationshipLabel,
  getWedgeFillColor,
  ROOT_PERSON_ID,
} from '../utils/genealogy';

interface TreeViewProps {
  dataset: TreeDataset;
  layoutMode: TreeLayoutMode;
  maxGenerationsCap: number | 'all';
  selectedPersonId: string | null;
  highlightedPathAhnens: Set<number> | null;
  highlightedPersonIds: Set<string> | null;
  focusRequest: { personId: string; nonce: number } | null;
  zoomControlSignal: { action: 'in' | 'out' | 'reset'; nonce: number } | null;
  onZoomPctChange: (pct: number) => void;
  onSelectPerson: (personId: string) => void;
}

interface FanWedge {
  key: string;
  ahnen: number;
  person: Person;
  generation: number;
  quadrant: 0 | 1 | 2 | 3;
  r0: number;
  r1: number;
  deg0: number; // -108 .. +108 where 0 is straight up (12 o'clock)
  deg1: number;
  midDeg: number;
  midR: number;
  pathD: string;
  fill: string;
}

const FAN_TOTAL_DEG = 216;
const FAN_START_DEG = -108; // degrees from 12 o'clock

function getRingBounds(generation: number): [number, number] {
  // generation 2 = parents, 3 = grandparents, 4 = great-grandparents...
  if (generation === 2) return [66, 140];
  if (generation === 3) return [140, 236];
  if (generation === 4) return [236, 358];
  const base = 358;
  const step = 124;
  const r0 = base + (generation - 5) * step;
  return [r0, r0 + step];
}

function polarFromTopDeg(r: number, degFromTop: number): [number, number] {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return [r * Math.cos(rad), r * Math.sin(rad)];
}

function describeArcWedge(r0: number, r1: number, deg0: number, deg1: number): string {
  const [x0Out, y0Out] = polarFromTopDeg(r1, deg0);
  const [x1Out, y1Out] = polarFromTopDeg(r1, deg1);
  const [x1In, y1In] = polarFromTopDeg(r0, deg1);
  const [x0In, y0In] = polarFromTopDeg(r0, deg0);
  const largeArc = deg1 - deg0 > 180 ? 1 : 0;

  return [
    `M ${x0Out.toFixed(2)} ${y0Out.toFixed(2)}`,
    `A ${r1} ${r1} 0 ${largeArc} 1 ${x1Out.toFixed(2)} ${y1Out.toFixed(2)}`,
    `L ${x1In.toFixed(2)} ${y1In.toFixed(2)}`,
    `A ${r0} ${r0} 0 ${largeArc} 0 ${x0In.toFixed(2)} ${y0In.toFixed(2)}`,
    'Z',
  ].join(' ');
}

interface PedigreeNodePos {
  ahnen: number;
  person: Person;
  generation: number;
  x: number;
  y: number;
  parentFatherAhnen?: number;
  parentMotherAhnen?: number;
}

export const TreeView: React.FC<TreeViewProps> = ({
  dataset,
  layoutMode,
  maxGenerationsCap,
  selectedPersonId,
  highlightedPathAhnens,
  highlightedPersonIds,
  focusRequest,
  zoomControlSignal,
  onZoomPctChange,
  onSelectPerson,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  });
  const [hovered, setHovered] = useState<{
    person: Person;
    clientX: number;
    clientY: number;
  } | null>(null);

  const peopleById = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of dataset.people) m.set(p.id, p);
    return m;
  }, [dataset.people]);

  const rootPerson =
    peopleById.get(ROOT_PERSON_ID) ||
    dataset.people.find((p) => p.ahnenNumbers.includes(1)) ||
    dataset.people[0];

  // Include verified / probable / user-added / linked hypothesized direct ancestors (no "gap" fake boxes)
  const eligibleAncestors = useMemo(() => {
    return dataset.people.filter((p) => {
      if (!p.ahnenNumbers || p.ahnenNumbers.length === 0) return false;
      if (p.confidence === 'gap') {
        return Boolean(p.isCustom);
      }
      return true;
    });
  }, [dataset.people]);

  const isFanMode = layoutMode === 'fan' || layoutMode === 'fan-compact';
  const effectiveGenCap =
    maxGenerationsCap === 'all' ? 25 : maxGenerationsCap;

  const { wedges, maxRadius } = useMemo(() => {
    const list: FanWedge[] = [];
    let maxR = 340;

    if (layoutMode === 'fan-compact') {
      // Build connected binary ancestor tree for proportional leaf-weighted angular allocation
      const byAhnen = new Map<number, Person[]>();
      const activeNodes = new Set<number>([1]);

      for (const person of eligibleAncestors) {
        for (const ahnen of person.ahnenNumbers) {
          if (ahnen <= 1) continue;
          const gen = Math.floor(Math.log2(ahnen)) + 1;
          if (gen > effectiveGenCap) continue;
          const arr = byAhnen.get(ahnen) || [];
          arr.push(person);
          byAhnen.set(ahnen, arr);

          let cur = ahnen;
          while (cur >= 1) {
            activeNodes.add(cur);
            cur = Math.floor(cur / 2);
          }
        }
      }

      const sortedActive = Array.from(activeNodes).sort((a, b) => b - a);
      const weights = new Map<number, number>();
      for (const u of sortedActive) {
        const wL = weights.get(u * 2) || 0;
        const wR = weights.get(u * 2 + 1) || 0;
        weights.set(u, wL + wR > 0 ? wL + wR : 1);
      }

      const spans = new Map<number, [number, number]>();
      spans.set(1, [FAN_START_DEG, FAN_START_DEG + FAN_TOTAL_DEG]);
      if (activeNodes.has(2) && activeNodes.has(3)) {
        spans.set(2, [-108, 0]);
        spans.set(3, [0, 108]);
      } else if (activeNodes.has(2)) {
        spans.set(2, [-108, 0]);
      } else if (activeNodes.has(3)) {
        spans.set(3, [0, 108]);
      }

      const ascActive = Array.from(activeNodes).sort((a, b) => a - b);
      for (const u of ascActive) {
        if (u === 1) continue;
        const span = spans.get(u);
        if (!span) continue;
        const [d0, d1] = span;
        const left = u * 2;
        const right = u * 2 + 1;
        const hasL = activeNodes.has(left);
        const hasR = activeNodes.has(right);
        if (hasL && hasR) {
          const rawWL = weights.get(left) || 1;
          const rawWR = weights.get(right) || 1;
          // At Gen 2 -> Gen 3, enforce gentle floor so all 4 grandparent quadrants stay balanced
          const wL = u <= 3 ? Math.max(2.5, rawWL) : rawWL;
          const wR = u <= 3 ? Math.max(2.5, rawWR) : rawWR;
          const split = d0 + ((d1 - d0) * wL) / (wL + wR);
          spans.set(left, [d0, split]);
          spans.set(right, [split, d1]);
        } else if (hasL) {
          spans.set(left, [d0, d1]);
        } else if (hasR) {
          spans.set(right, [d0, d1]);
        }
      }

      for (const [ahnen, peopleAtSlot] of byAhnen.entries()) {
        const span = spans.get(ahnen);
        if (!span) continue;
        const [deg0, deg1] = span;
        const gen = Math.floor(Math.log2(ahnen)) + 1;
        const [r0, r1] = getRingBounds(gen);
        if (r1 > maxR) maxR = r1;
        const quad = computeQuadrantFromAhnen(ahnen);

        for (const person of peopleAtSlot) {
          list.push({
            key: `${person.id}-${ahnen}-compact`,
            ahnen,
            person,
            generation: gen,
            quadrant: quad,
            r0,
            r1,
            deg0,
            deg1,
            midDeg: (deg0 + deg1) / 2,
            midR: (r0 + r1) / 2,
            pathD: describeArcWedge(r0, r1, deg0, deg1),
            fill: getWedgeFillColor(quad, gen, ahnen),
          });
        }
      }
    } else {
      // Strict Ahnentafel fan with overlap-free minimum readable outer wedge width for Gen >= 9
      const byGen = new Map<
        number,
        Array<{ person: Person; ahnen: number; deg0: number; deg1: number }>
      >();

      for (const person of eligibleAncestors) {
        for (const ahnen of person.ahnenNumbers) {
          if (ahnen <= 1) continue;
          const gen = Math.floor(Math.log2(ahnen)) + 1;
          if (gen > effectiveGenCap) continue;

          const slots = Math.pow(2, gen - 1);
          const k = ahnen - slots;
          if (k < 0 || k >= slots) continue;

          const deg0 = FAN_START_DEG + (k / slots) * FAN_TOTAL_DEG;
          const deg1 = FAN_START_DEG + ((k + 1) / slots) * FAN_TOTAL_DEG;
          const arr = byGen.get(gen) || [];
          arr.push({ person, ahnen, deg0, deg1 });
          byGen.set(gen, arr);
        }
      }

      const MIN_OUTER_DEG = 0.98;
      const renderedSpans = new Map<number, [number, number]>();
      const populatedSet = new Set<number>();
      for (const entries of byGen.values()) {
        for (const e of entries) populatedSet.add(e.ahnen);
      }

      const getGen6SectorBounds = (ahnen: number): [number, number] => {
        let cur = ahnen;
        let g = Math.floor(Math.log2(cur)) + 1;
        while (g > 6 && cur > 1) {
          cur = Math.floor(cur / 2);
          g -= 1;
        }
        if (g === 6) {
          const k6 = cur - 32;
          const s0 = FAN_START_DEG + (k6 / 32) * FAN_TOTAL_DEG;
          const s1 = FAN_START_DEG + ((k6 + 1) / 32) * FAN_TOTAL_DEG;
          return [s0, s1];
        }
        return [FAN_START_DEG, FAN_START_DEG + FAN_TOTAL_DEG];
      };

      const sortedGens = Array.from(byGen.keys()).sort((a, b) => a - b);

      for (const gen of sortedGens) {
        const entries = byGen.get(gen)!;
        entries.sort((a, b) => a.ahnen - b.ahnen);
        const [r0, r1] = getRingBounds(gen);
        if (r1 > maxR) maxR = r1;

        const naturalSpan = FAN_TOTAL_DEG / Math.pow(2, gen - 1);
        let adjusted: Array<{
          person: Person;
          ahnen: number;
          deg0: number;
          deg1: number;
        }>;

        if (naturalSpan >= MIN_OUTER_DEG) {
          adjusted = entries;
        } else {
          // Partition by Gen-6 sub-lineage sector so deep colonial spines never bleed across branch spokes
          const bySector = new Map<
            string,
            {
              bounds: [number, number];
              items: Array<{ person: Person; ahnen: number; mid: number }>;
            }
          >();

          for (const item of entries) {
            const bounds = getGen6SectorBounds(item.ahnen);
            const sKey = `${bounds[0].toFixed(3)}:${bounds[1].toFixed(3)}`;
            let bucket = bySector.get(sKey);
            if (!bucket) {
              bucket = { bounds, items: [] };
              bySector.set(sKey, bucket);
            }
            // Anchor desired center over rendered parent wedge when available for straight radial columns
            const parentAhnen = Math.floor(item.ahnen / 2);
            const parentSpan = renderedSpans.get(parentAhnen);
            const siblingAhnen =
              item.ahnen % 2 === 0 ? item.ahnen + 1 : item.ahnen - 1;
            const hasPopulatedSibling = populatedSet.has(siblingAhnen);
            let desiredMid = (item.deg0 + item.deg1) / 2;
            if (parentSpan) {
              const pMid = (parentSpan[0] + parentSpan[1]) / 2;
              if (!hasPopulatedSibling) {
                desiredMid = pMid;
              } else {
                desiredMid =
                  item.ahnen % 2 === 0
                    ? pMid - MIN_OUTER_DEG * 0.5
                    : pMid + MIN_OUTER_DEG * 0.5;
              }
            }
            bucket.items.push({
              person: item.person,
              ahnen: item.ahnen,
              mid: desiredMid,
            });
          }

          adjusted = [];
          for (const { bounds, items } of bySector.values()) {
            const [secStart, secEnd] = bounds;
            const groups: Array<
              Array<{ person: Person; ahnen: number; mid: number }>
            > = [];

            for (const item of items) {
              const lastGroup = groups[groups.length - 1];
              if (!lastGroup) {
                groups.push([item]);
              } else {
                const firstMid = lastGroup[0].mid;
                const lastMid = lastGroup[lastGroup.length - 1].mid;
                const groupCenter = (firstMid + lastMid) / 2;
                const groupRight =
                  groupCenter + (lastGroup.length * MIN_OUTER_DEG) / 2;
                const itemLeft = item.mid - MIN_OUTER_DEG / 2;
                if (itemLeft < groupRight + 0.04) {
                  lastGroup.push(item);
                } else {
                  groups.push([item]);
                }
              }
            }

            for (const grp of groups) {
              const effSpan =
                grp.length * MIN_OUTER_DEG <= secEnd - secStart
                  ? MIN_OUTER_DEG
                  : (secEnd - secStart) / grp.length;
              const totalSpan = grp.length * effSpan;
              const center = (grp[0].mid + grp[grp.length - 1].mid) / 2;
              let start = center - totalSpan / 2;
              if (start < secStart) start = secStart;
              if (start + totalSpan > secEnd) {
                start = secEnd - totalSpan;
              }
              grp.forEach((gItem, idx) => {
                adjusted.push({
                  person: gItem.person,
                  ahnen: gItem.ahnen,
                  deg0: start + idx * effSpan,
                  deg1: start + (idx + 1) * effSpan,
                });
              });
            }
          }
        }

        for (const item of adjusted) {
          renderedSpans.set(item.ahnen, [item.deg0, item.deg1]);
          const quad = computeQuadrantFromAhnen(item.ahnen);
          list.push({
            key: `${item.person.id}-${item.ahnen}`,
            ahnen: item.ahnen,
            person: item.person,
            generation: gen,
            quadrant: quad,
            r0,
            r1,
            deg0: item.deg0,
            deg1: item.deg1,
            midDeg: (item.deg0 + item.deg1) / 2,
            midR: (r0 + r1) / 2,
            pathD: describeArcWedge(r0, r1, item.deg0, item.deg1),
            fill: getWedgeFillColor(quad, gen, item.ahnen),
          });
        }
      }
    }

    list.sort((a, b) => a.ahnen - b.ahnen);
    return { wedges: list, maxRadius: maxR };
  }, [eligibleAncestors, effectiveGenCap, layoutMode]);

  // Pedigree layout positions (recursive compact spacing so populated branches pack cleanly)
  const pedigreeLayout = useMemo(() => {
    const byAhnen = new Map<number, Person>();
    const pedCap = Math.min(effectiveGenCap, 15);
    for (const p of eligibleAncestors) {
      for (const a of p.ahnenNumbers) {
        const g = Math.floor(Math.log2(a)) + 1;
        if (g <= pedCap && !byAhnen.has(a)) {
          byAhnen.set(a, p);
        }
      }
    }
    if (rootPerson && !byAhnen.has(1)) {
      byAhnen.set(1, rootPerson);
    }

    const nodes = new Map<number, PedigreeNodePos>();
    const CARD_STEP_Y = 86;
    const COL_STEP_X = 276;
    let leafCursor = 0;

    const placeSubtree = (ahnen: number, gen: number): number | null => {
      const person = byAhnen.get(ahnen);
      if (!person) return null;

      const fA = ahnen * 2;
      const mA = ahnen * 2 + 1;
      const hasF = gen < pedCap && byAhnen.has(fA);
      const hasM = gen < pedCap && byAhnen.has(mA);

      let yPos: number;
      const fy = hasF ? placeSubtree(fA, gen + 1) : null;
      const my = hasM ? placeSubtree(mA, gen + 1) : null;

      if (fy !== null && my !== null) {
        yPos = (fy + my) / 2;
      } else if (fy !== null) {
        yPos = fy;
      } else if (my !== null) {
        yPos = my;
      } else {
        yPos = leafCursor * CARD_STEP_Y;
        leafCursor += 1;
      }

      nodes.set(ahnen, {
        ahnen,
        person,
        generation: gen,
        x: (gen - 1) * COL_STEP_X,
        y: yPos,
        parentFatherAhnen: fy !== null ? fA : undefined,
        parentMotherAhnen: my !== null ? mA : undefined,
      });
      return yPos;
    };

    placeSubtree(1, 1);
    const arr = Array.from(nodes.values());
    const minY = arr.reduce((acc, n) => Math.min(acc, n.y), 0);
    const maxY = arr.reduce((acc, n) => Math.max(acc, n.y), 0);
    const maxX = arr.reduce((acc, n) => Math.max(acc, n.x), 0);
    return { nodes, list: arr, minY, maxY, maxX };
  }, [eligibleAncestors, effectiveGenCap, rootPerson]);

  // Track window resize
  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const computeFitTransform = useMemo(() => {
    return () => {
      const w = viewport.w;
      const h = viewport.h;
      if (isFanMode) {
        // Compute tight bounding box across all actually populated wedges + center medallion
        let minX = -75;
        let maxX = 75;
        let minY = -75;
        let maxY = 65;

        for (const wg of wedges) {
          const sampleAngles = [wg.deg0, wg.midDeg, wg.deg1];
          if (wg.deg0 < -90 && wg.deg1 > -90) sampleAngles.push(-90);
          if (wg.deg0 < 0 && wg.deg1 > 0) sampleAngles.push(0);
          if (wg.deg0 < 90 && wg.deg1 > 90) sampleAngles.push(90);

          for (const ang of sampleAngles) {
            for (const rad of [wg.r0, wg.r1]) {
              const [px, py] = polarFromTopDeg(rad, ang);
              if (px < minX) minX = px;
              if (px > maxX) maxX = px;
              if (py < minY) minY = py;
              if (py > maxY) maxY = py;
            }
          }
        }

        const spanW = Math.max(240, maxX - minX);
        const spanH = Math.max(220, maxY - minY);
        const padLeft = 86;
        const padRight = 86;
        const padTop = 76;
        const padBottom = 114;
        const availW = Math.max(320, w - padLeft - padRight);
        const availH = Math.max(240, h - padTop - padBottom);
        const k = Math.min(1.25, Math.max(0.14, Math.min(availW / spanW, availH / spanH)));
        const boxCx = (minX + maxX) / 2;
        const boxCy = (minY + maxY) / 2;
        const cx = padLeft + availW / 2 - boxCx * k;
        const cy = padTop + availH / 2 - boxCy * k;
        return zoomIdentity.translate(cx, cy).scale(k);
      } else {
        const treeW = pedigreeLayout.maxX + 280;
        const treeH = Math.max(240, pedigreeLayout.maxY - pedigreeLayout.minY + 140);
        const availW = Math.max(320, w - 140);
        const availH = Math.max(280, h - 180);
        const k = Math.min(1.0, Math.max(0.2, Math.min(availW / treeW, availH / treeH)));
        const midTreeY = (pedigreeLayout.minY + pedigreeLayout.maxY) / 2;
        const tx = Math.max(64, (w - treeW * k) / 2 + 20);
        const ty = h / 2 - midTreeY * k;
        return zoomIdentity.translate(tx, ty).scale(k);
      }
    };
  }, [viewport, isFanMode, wedges, maxRadius, pedigreeLayout]);

  // Initialize D3 zoom behavior
  useEffect(() => {
    if (!svgRef.current) return;
    const svgSel = select(svgRef.current);

    const zb = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4.5])
      .on('zoom', (event) => {
        setTransform(event.transform);
        // Display zoom relative to natural reading scale so zoomed-out large fan shows ~15%-85% cleanly
        onZoomPctChange(Math.round(event.transform.k * 100));
      });

    zoomBehaviorRef.current = zb;
    svgSel.call(zb);
    svgSel.on('dblclick.zoom', null);

    const initial = computeFitTransform();
    svgSel.call(zb.transform, initial);

    return () => {
      svgSel.on('.zoom', null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutMode]);

  // Re-fit smoothly when maxRadius grows substantially on initial load or generation cap change
  const prevCapRef = useRef<string>(`${maxGenerationsCap}-${wedges.length > 5}`);
  useEffect(() => {
    const sig = `${maxGenerationsCap}-${wedges.length > 5}-${maxRadius}`;
    if (sig !== prevCapRef.current && svgRef.current && zoomBehaviorRef.current) {
      prevCapRef.current = sig;
      const fit = computeFitTransform();
      (select(svgRef.current) as any)
        .transition()
        .duration(380)
        .call(zoomBehaviorRef.current.transform, fit);
    }
  }, [maxGenerationsCap, wedges.length, maxRadius, computeFitTransform]);

  // Handle zoom +/-/reset controls
  useEffect(() => {
    if (!zoomControlSignal || !svgRef.current || !zoomBehaviorRef.current) return;
    const svgSel = select(svgRef.current) as any;
    const zb = zoomBehaviorRef.current;
    if (zoomControlSignal.action === 'in') {
      svgSel.transition().duration(220).call(zb.scaleBy, 1.3);
    } else if (zoomControlSignal.action === 'out') {
      svgSel.transition().duration(220).call(zb.scaleBy, 1 / 1.3);
    } else {
      const fit = computeFitTransform();
      svgSel.transition().duration(360).call(zb.transform, fit);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomControlSignal]);

  // Handle "Show in tree" smooth focus onto a specific person
  useEffect(() => {
    if (!focusRequest || !svgRef.current || !zoomBehaviorRef.current) return;
    const pid = focusRequest.personId;
    const svgSel = select(svgRef.current) as any;
    const zb = zoomBehaviorRef.current;
    const targetCenterX = (viewport.w - 440) / 2;
    const targetCenterY = viewport.h / 2;

    if (isFanMode) {
      if (pid === ROOT_PERSON_ID) {
        const t = zoomIdentity.translate(targetCenterX, targetCenterY + 60).scale(1.1);
        svgSel.transition().duration(480).call(zb.transform, t);
        return;
      }
      const wMatch = wedges.find((w) => w.person.id === pid);
      if (wMatch) {
        const [wx, wy] = polarFromTopDeg(wMatch.midR, wMatch.midDeg);
        const arcRad = ((wMatch.deg1 - wMatch.deg0) * Math.PI) / 180;
        const naturalArcPx = wMatch.midR * arcRad;
        const desiredK = Math.min(2.8, Math.max(0.85, 36 / Math.max(4, naturalArcPx)));
        const t = zoomIdentity
          .translate(targetCenterX - wx * desiredK, targetCenterY - wy * desiredK)
          .scale(desiredK);
        svgSel.transition().duration(520).call(zb.transform, t);
      }
    } else {
      const node = pedigreeLayout.list.find((n) => n.person.id === pid);
      if (node) {
        const desiredK = 0.95;
        const t = zoomIdentity
          .translate(
            targetCenterX - (node.x + 110) * desiredK,
            targetCenterY - node.y * desiredK
          )
          .scale(desiredK);
        svgSel.transition().duration(520).call(zb.transform, t);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  const hasPathHighlight =
    (highlightedPathAhnens && highlightedPathAhnens.size > 0) ||
    (highlightedPersonIds && highlightedPersonIds.size > 0);

  return (
    <div className="canvas-viewport">
      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.k})`}>
          {isFanMode ? (
            <>
              {/* Ancestor Ahnentafel Fan Wedges */}
              {wedges.map((w) => {
                const isSelected = selectedPersonId === w.person.id;
                const isInPath =
                  (highlightedPathAhnens && highlightedPathAhnens.has(w.ahnen)) ||
                  (highlightedPersonIds && highlightedPersonIds.has(w.person.id));
                const isHovered = hovered?.person.id === w.person.id;
                const dimmed = hasPathHighlight && !isInPath && !isSelected;

                const deltaRad = ((w.deg1 - w.deg0) * Math.PI) / 180;
                const arcWidthModel = w.midR * deltaRad;
                const radialDepth = w.r1 - w.r0;
                const screenArcPx = arcWidthModel * transform.k;

                // Tangential for wide Gen 2 & Gen 3 wedges; radial whenever narrow so labels never squeeze
                const isTangential =
                  w.generation <= 3 && arcWidthModel >= radialDepth * 0.68;
                const showPrimaryText = isTangential
                  ? screenArcPx >= 24
                  : screenArcPx >= 8.2;
                // Require both screen chord >= 36px AND model-space chord >= 29.5u so 2-line text never overflows narrow radial wedges at high zoom
                const showLifespan = isTangential
                  ? screenArcPx >= 48
                  : arcWidthModel >= 29.5 && screenArcPx >= 36;

                const [tx, ty] = polarFromTopDeg(w.midR, w.midDeg);
                // Keep text right-side up in all quadrants
                const radialRot =
                  w.midDeg < 0 ? w.midDeg + 90 : w.midDeg - 90;
                const tangentialRot =
                  Math.abs(w.midDeg) > 95
                    ? w.midDeg > 0
                      ? w.midDeg - 180
                      : w.midDeg + 180
                    : w.midDeg;

                const fontPx = isTangential
                  ? w.generation === 2
                    ? 14.5
                    : 13.5
                  : Math.min(
                      11.5,
                      Math.max(
                        6.8,
                        Math.min(radialDepth * 0.092, arcWidthModel * 0.64)
                      )
                    );

                const maxRadialChars = Math.max(
                  11,
                  Math.floor((radialDepth - 14) / (fontPx * 0.54))
                );

                const nameLabel = isTangential
                  ? w.generation <= 3 && screenArcPx < 84
                    ? w.person.givenName
                    : formatCompactName(w.person, 19)
                  : formatCompactName(
                      w.person,
                      screenArcPx < 15
                        ? Math.min(15, maxRadialChars)
                        : maxRadialChars
                    );

                const spanLabel = formatLifespan(w.person, true);

                return (
                  <g
                    key={w.key}
                    className="fan-wedge"
                    data-person-id={w.person.id}
                    data-ahnen={w.ahnen}
                    style={{
                      cursor: 'pointer',
                      opacity: dimmed ? 0.36 : 1,
                      transition: 'opacity 180ms ease-out',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setHovered(null);
                      onSelectPerson(w.person.id);
                    }}
                    onMouseEnter={(e) =>
                      setHovered({
                        person: w.person,
                        clientX: e.clientX,
                        clientY: e.clientY,
                      })
                    }
                    onMouseMove={(e) =>
                      setHovered({
                        person: w.person,
                        clientX: e.clientX,
                        clientY: e.clientY,
                      })
                    }
                    onMouseLeave={() => setHovered(null)}
                  >
                    <path
                      d={w.pathD}
                      fill={w.fill}
                      stroke={
                        isSelected || isInPath
                          ? '#7C5836'
                          : isHovered
                          ? '#4A4640'
                          : w.deg1 - w.deg0 < 2.2
                          ? '#DDD6CA'
                          : '#FAF9F5'
                      }
                      strokeWidth={
                        isSelected || isInPath
                          ? Math.max(1.4, 2.0 / transform.k)
                          : isHovered
                          ? Math.max(1.1, 1.5 / transform.k)
                          : w.deg1 - w.deg0 < 2.2
                          ? Math.min(1.35, Math.max(0.45, 0.55 / transform.k))
                          : Math.min(2.6, Math.max(0.55, 0.9 / transform.k))
                      }
                    />

                    {showPrimaryText && (
                      <g
                        transform={`translate(${tx.toFixed(2)}, ${ty.toFixed(
                          2
                        )}) rotate(${(isTangential
                          ? tangentialRot
                          : radialRot
                        ).toFixed(2)})`}
                        pointerEvents="none"
                      >
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          y={showLifespan && spanLabel ? -6 : 0}
                          style={{
                            fontFamily: 'var(--font-serif)',
                            fontSize: fontPx,
                            fontWeight: 500,
                            fill: '#262421',
                            letterSpacing: '-0.01em',
                          }}
                        >
                          {nameLabel}
                        </text>
                        {showLifespan && spanLabel && (
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            y={8.5}
                            style={{
                              fontFamily: 'var(--font-sans)',
                              fontSize: 8.8,
                              fill: '#66615A',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {spanLabel}
                          </text>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Root Center Medallion (Zachary Alan Orr) */}
              {rootPerson && (
                <g
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPerson(rootPerson.id);
                  }}
                  onMouseEnter={(e) =>
                    setHovered({
                      person: rootPerson,
                      clientX: e.clientX,
                      clientY: e.clientY,
                    })
                  }
                  onMouseMove={(e) =>
                    setHovered({
                      person: rootPerson,
                      clientX: e.clientX,
                      clientY: e.clientY,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <circle
                    cx={0}
                    cy={0}
                    r={62}
                    fill="#FAF9F5"
                    stroke={
                      selectedPersonId === rootPerson.id ? '#7C5836' : '#E6E2DA'
                    }
                    strokeWidth={selectedPersonId === rootPerson.id ? 2 : 1}
                  />
                  {rootPerson.avatarUrl ? (
                    <>
                      <defs>
                        <clipPath id="root-avatar-clip">
                          <rect x={-21} y={-28} width={42} height={42} rx={7} />
                        </clipPath>
                      </defs>
                      <image
                        href={rootPerson.avatarUrl}
                        x={-21}
                        y={-28}
                        width={42}
                        height={42}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath="url(#root-avatar-clip)"
                      />
                    </>
                  ) : (
                    <>
                      <rect
                        x={-20}
                        y={-27}
                        width={40}
                        height={40}
                        rx={9}
                        fill="#EAE6DF"
                        stroke="#DCD7CD"
                        strokeWidth={0.8}
                      />
                      <text
                        x={0}
                        y={-6}
                        textAnchor="middle"
                        dominantBaseline="central"
                        style={{
                          fontFamily: 'var(--font-serif)',
                          fontStyle: 'italic',
                          fontSize: 16,
                          fill: '#5B5750',
                        }}
                      >
                        {getInitials(rootPerson)}
                      </text>
                    </>
                  )}
                  <text
                    x={0}
                    y={24}
                    textAnchor="middle"
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: 11.5,
                      fontWeight: 500,
                      fill: '#1F1E1C',
                    }}
                  >
                    {rootPerson.displayName}
                  </text>
                  <text
                    x={0}
                    y={36}
                    textAnchor="middle"
                    style={{
                      fontFamily: 'var(--font-sans)',
                      fontSize: 9,
                      fill: '#8A857C',
                    }}
                  >
                    You
                  </text>
                </g>
              )}
            </>
          ) : (
            /* Horizontal Pedigree Tree View */
            <g>
              {/* Connectors */}
              {pedigreeLayout.list.map((node) => {
                const links: Array<{ to: PedigreeNodePos; key: string }> = [];
                if (node.parentFatherAhnen) {
                  const f = pedigreeLayout.nodes.get(node.parentFatherAhnen);
                  if (f) links.push({ to: f, key: `${node.ahnen}-f` });
                }
                if (node.parentMotherAhnen) {
                  const m = pedigreeLayout.nodes.get(node.parentMotherAhnen);
                  if (m) links.push({ to: m, key: `${node.ahnen}-m` });
                }
                return links.map(({ to, key }) => {
                  const x1 = node.x + 224;
                  const y1 = node.y;
                  const x2 = to.x;
                  const y2 = to.y;
                  const mx = (x1 + x2) / 2;
                  const isHighlighted =
                    highlightedPathAhnens?.has(node.ahnen) &&
                    highlightedPathAhnens?.has(to.ahnen);
                  return (
                    <path
                      key={key}
                      d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={isHighlighted ? '#7C5836' : '#D6D1C7'}
                      strokeWidth={isHighlighted ? 2.2 : 1.2}
                    />
                  );
                });
              })}

              {/* Pedigree Cards */}
              {pedigreeLayout.list.map((node) => {
                const isSelected = selectedPersonId === node.person.id;
                const isInPath =
                  highlightedPathAhnens?.has(node.ahnen) ||
                  highlightedPersonIds?.has(node.person.id);
                const quad = computeQuadrantFromAhnen(node.ahnen);
                const accent =
                  node.ahnen === 1
                    ? '#2C2B29'
                    : getWedgeFillColor(quad, Math.min(5, node.generation), node.ahnen);
                const span = formatLifespan(node.person);

                return (
                  <g
                    key={`ped-${node.ahnen}`}
                    className="pedigree-card"
                    data-person-id={node.person.id}
                    data-ahnen={node.ahnen}
                    transform={`translate(${node.x}, ${node.y - 31})`}
                    style={{ cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPerson(node.person.id);
                    }}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={224}
                      height={62}
                      rx={12}
                      fill="#FFFFFF"
                      stroke={
                        isSelected || isInPath ? '#7C5836' : '#E2DDD4'
                      }
                      strokeWidth={isSelected || isInPath ? 2 : 1}
                    />
                    <rect
                      x={6}
                      y={8}
                      width={5}
                      height={46}
                      rx={2.5}
                      fill={accent}
                    />
                    <text
                      x={20}
                      y={24}
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: 14.5,
                        fontWeight: 500,
                        fill: '#1F1E1C',
                      }}
                    >
                      {formatCompactName(node.person, 23)}
                    </text>
                    <text
                      x={20}
                      y={41}
                      style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: 11,
                        fill: '#68645E',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {span || `Gen ${node.generation}`}
                      {node.person.birthPlaceLabel
                        ? ` · ${node.person.birthPlaceLabel.split(',')[0]}`
                        : ''}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </g>
      </svg>

      {/* Floating Dark Hover Pill Tooltip */}
      {hovered && (
        <div
          className="fan-tooltip"
          style={{ left: hovered.clientX, top: hovered.clientY }}
        >
          <span>{hovered.person.displayName}</span>
          {formatLifespan(hovered.person) && (
            <span className="fan-tooltip-sub">
              {formatLifespan(hovered.person)}
            </span>
          )}
          <span className="fan-tooltip-sub">
            · {getRelationshipLabel(hovered.person, peopleById)}
            {hovered.person.confidence === 'hypothesized' ? ' · Unproven link' : ''}
          </span>
        </div>
      )}
    </div>
  );
};
