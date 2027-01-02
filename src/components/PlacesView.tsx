import React, { useEffect, useMemo, useRef, useState } from 'react';
import { renderInlineMarkdown } from '../utils/markdown';
import { geoMercator, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, ZoomBehavior, ZoomTransform } from 'd3-zoom';
import 'd3-transition';
import { feature, mesh } from 'topojson-client';
import worldTopo from 'world-atlas/countries-50m.json';
import usStatesTopo from 'us-atlas/states-10m.json';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import {
  Artifact,
  EraFilter,
  LifeEvent,
  Person,
  Place,
  TreeDataset,
} from '../types';
import {
  extractYear,
  getInitials,
  getRelationshipLabel,
  matchesEraFilter,
} from '../utils/genealogy';

interface PlacesViewProps {
  dataset: TreeDataset;
  eraFilter: EraFilter;
  selectedPlaceId: string | null;
  zoomControlSignal: { action: 'in' | 'out' | 'reset'; nonce: number } | null;
  onZoomPctChange: (pct: number) => void;
  onSelectPlace: (placeId: string | null) => void;
  onSelectPerson: (personId: string) => void;
  onOpenArtifact: (artifactId: string) => void;
}

interface PlaceStats {
  place: Place;
  people: Person[];
  events: LifeEvent[];
  artifacts: Artifact[];
  minYear?: number;
  maxYear?: number;
  totalWeight: number;
}

interface ScreenCluster {
  id: string;
  sx: number;
  sy: number;
  places: PlaceStats[];
  primaryPlace: PlaceStats;
  totalCount: number;
  containsSelected: boolean;
}

export const PlacesView: React.FC<PlacesViewProps> = ({
  dataset,
  eraFilter,
  selectedPlaceId,
  zoomControlSignal,
  onZoomPctChange,
  onSelectPlace,
  onSelectPerson,
  onOpenArtifact,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  });
  const [drawerFilter, setDrawerFilter] = useState('');
  const [nearbyMenuOpen, setNearbyMenuOpen] = useState(false);
  const [clusterContextIds, setClusterContextIds] = useState<string[]>([]);

  useEffect(() => {
    const onResize = () =>
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const peopleById = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of dataset.people) m.set(p.id, p);
    return m;
  }, [dataset.people]);

  // Decode Natural Earth 50m countries + 10m US States once
  const { countriesGeo, countryBordersPath, usStatesBordersGeo } = useMemo(() => {
    const wTopo = worldTopo as any;
    const uTopo = usStatesTopo as any;
    const countries = feature(wTopo, wTopo.objects.countries);
    const countryMesh = mesh(
      wTopo,
      wTopo.objects.countries,
      (a: any, b: any) => a !== b
    );
    const statesMesh = mesh(
      uTopo,
      uTopo.objects.states,
      (a: any, b: any) => a !== b
    );
    return {
      countriesGeo: countries,
      countryBordersPath: countryMesh,
      usStatesBordersGeo: statesMesh,
    };
  }, []);

  // Base projection normalized to 1440x900 logical map plane
  const { projection, landPathD, countryBordersD, usStateBordersD } = useMemo(() => {
    const proj = geoMercator().scale(220).translate([720, 490]);
    const pathGen = geoPath(proj);
    return {
      projection: proj,
      landPathD: pathGen(countriesGeo as any) || '',
      countryBordersD: pathGen(countryBordersPath as any) || '',
      usStateBordersD: pathGen(usStatesBordersGeo as any) || '',
    };
  }, [countriesGeo, countryBordersPath, usStatesBordersGeo]);

  // Aggregate people, events, and artifacts per place filtered by eraFilter
  const placeStatsList: PlaceStats[] = useMemo(() => {
    const list: PlaceStats[] = [];

    for (const place of dataset.places) {
      if (
        typeof place.lat !== 'number' ||
        typeof place.lng !== 'number' ||
        Number.isNaN(place.lat) ||
        Number.isNaN(place.lng)
      ) {
        continue;
      }

      const evs = dataset.events.filter((ev) => {
        if (ev.placeId !== place.id) return false;
        const yr = ev.year ?? extractYear(ev.dateLabel);
        return matchesEraFilter(yr, eraFilter);
      });

      const pSet = new Map<string, Person>();
      for (const p of dataset.people) {
        const bYr = extractYear(p.birthDate, p.birthYear);
        const dYr = extractYear(p.deathDate, p.deathYear);
        if (p.birthPlaceId === place.id && matchesEraFilter(bYr, eraFilter)) {
          pSet.set(p.id, p);
        }
        if (p.deathPlaceId === place.id && matchesEraFilter(dYr, eraFilter)) {
          pSet.set(p.id, p);
        }
      }
      for (const ev of evs) {
        const p = peopleById.get(ev.personId);
        if (p) pSet.set(p.id, p);
        for (const rpid of ev.relatedPersonIds || []) {
          const rp = peopleById.get(rpid);
          if (rp) pSet.set(rp.id, rp);
        }
      }

      const arts = dataset.artifacts.filter((a) => {
        if (a.placeId !== place.id) return false;
        return matchesEraFilter(a.year ?? extractYear(a.dateLabel), eraFilter);
      });

      const people = Array.from(pSet.values());
      const totalWeight = Math.max(evs.length, people.length) + (evs.length > 0 ? 0 : 0);
      if (people.length === 0 && evs.length === 0 && arts.length === 0) {
        continue;
      }

      const years: number[] = [];
      for (const ev of evs) {
        if (ev.dateIsAccountYear) continue;
        const y = ev.year ?? extractYear(ev.dateLabel);
        if (y) years.push(y);
      }
      for (const p of people) {
        const by = extractYear(p.birthDate, p.birthYear);
        const dy = extractYear(p.deathDate, p.deathYear);
        if (by && p.birthPlaceId === place.id) years.push(by);
        if (dy && p.deathPlaceId === place.id) years.push(dy);
      }

      list.push({
        place,
        people,
        events: evs,
        artifacts: arts,
        minYear: years.length ? Math.min(...years) : undefined,
        maxYear: years.length ? Math.max(...years) : undefined,
        totalWeight: Math.max(1, evs.length || people.length),
      });
    }

    return list;
  }, [dataset.places, dataset.events, dataset.people, dataset.artifacts, eraFilter, peopleById]);

  const placeStatsById = useMemo(() => {
    const m = new Map<string, PlaceStats>();
    for (const ps of placeStatsList) m.set(ps.place.id, ps);
    return m;
  }, [placeStatsList]);

  const computeFitTransform = useMemo(() => {
    return () => {
      if (placeStatsList.length === 0) {
        return zoomIdentity.translate(viewport.w / 2 - 720 * 0.85, viewport.h / 2 - 450 * 0.85).scale(0.85);
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const ps of placeStatsList) {
        const pt = projection([ps.place.lng, ps.place.lat]);
        if (!pt) continue;
        minX = Math.min(minX, pt[0]);
        maxX = Math.max(maxX, pt[0]);
        minY = Math.min(minY, pt[1]);
        maxY = Math.max(maxY, pt[1]);
      }
      const spanX = Math.max(90, maxX - minX);
      const spanY = Math.max(60, maxY - minY);
      const availW = Math.max(320, viewport.w - 220);
      const availH = Math.max(240, viewport.h - 220);
      const k = Math.min(4.2, Math.max(0.75, Math.min(availW / spanX, availH / spanY) * 0.82));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      return zoomIdentity
        .translate(viewport.w / 2 - cx * k, viewport.h / 2 - cy * k)
        .scale(k);
    };
  }, [placeStatsList, projection, viewport]);

  // Setup D3 zoom on map SVG
  useEffect(() => {
    if (!svgRef.current) return;
    const svgSel = select(svgRef.current);
    const zb = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.65, 160])
      .on('zoom', (event) => {
        setTransform(event.transform);
        onZoomPctChange(Math.round(event.transform.k * 50));
      });

    zoomBehaviorRef.current = zb;
    svgSel.call(zb);
    svgSel.on('dblclick.zoom', null);

    const fit = computeFitTransform();
    svgSel.call(zb.transform, fit);

    return () => {
      svgSel.on('.zoom', null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-frame camera smoothly when era filter changes or place count expands significantly
  const prevMapFitSigRef = useRef<string>(`${eraFilter}-${placeStatsList.length > 5}`);
  useEffect(() => {
    const sig = `${eraFilter}-${placeStatsList.length > 5}-${placeStatsList.length > 35}`;
    if (
      sig !== prevMapFitSigRef.current &&
      svgRef.current &&
      zoomBehaviorRef.current
    ) {
      prevMapFitSigRef.current = sig;
      const fit = computeFitTransform();
      (select(svgRef.current) as any)
        .transition()
        .duration(420)
        .call(zoomBehaviorRef.current.transform, fit);
    }
  }, [eraFilter, placeStatsList.length, computeFitTransform]);

  // Handle +/-/fit zoom buttons
  useEffect(() => {
    if (!zoomControlSignal || !svgRef.current || !zoomBehaviorRef.current) return;
    const svgSel = select(svgRef.current) as any;
    const zb = zoomBehaviorRef.current;
    if (zoomControlSignal.action === 'in') {
      svgSel.transition().duration(240).call(zb.scaleBy, 1.45);
    } else if (zoomControlSignal.action === 'out') {
      svgSel.transition().duration(240).call(zb.scaleBy, 1 / 1.45);
    } else {
      const fit = computeFitTransform();
      svgSel.transition().duration(420).call(zb.transform, fit);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomControlSignal]);

  // Pan smoothly to externally selected place (e.g. clicked from Timeline or Search)
  const lastFocusedPlaceRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      !selectedPlaceId ||
      selectedPlaceId === lastFocusedPlaceRef.current ||
      !svgRef.current ||
      !zoomBehaviorRef.current
    ) {
      return;
    }
    lastFocusedPlaceRef.current = selectedPlaceId;
    const ps = placeStatsById.get(selectedPlaceId);
    if (!ps) return;
    const pt = projection([ps.place.lng, ps.place.lat]);
    if (!pt) return;
    const targetK = Math.max(transform.k, 5.5);
    const targetX = (viewport.w - 440) / 2 - pt[0] * targetK;
    const targetY = viewport.h / 2 - pt[1] * targetK;
    (select(svgRef.current) as any)
      .transition()
      .duration(480)
      .call(
        zoomBehaviorRef.current.transform,
        zoomIdentity.translate(targetX, targetY).scale(targetK)
      );
  }, [selectedPlaceId, placeStatsById, projection, transform.k, viewport]);

  // Dynamic zoom-aware screen-space clustering (radius >= r1+r2 so bubbles never physically overlap)
  const clusters: ScreenCluster[] = useMemo(() => {
    const mergeRadiusPx = transform.k > 18 ? 14 : transform.k > 6 ? 28 : 37;
    const projected = placeStatsList
      .map((ps) => {
        const pt = projection([ps.place.lng, ps.place.lat]);
        if (!pt) return null;
        return {
          ps,
          sx: pt[0] * transform.k + transform.x,
          sy: pt[1] * transform.k + transform.y,
        };
      })
      .filter(
        (x): x is { ps: PlaceStats; sx: number; sy: number } => Boolean(x)
      )
      .sort((a, b) => b.ps.totalWeight - a.ps.totalWeight);

    const out: ScreenCluster[] = [];

    for (const item of projected) {
      let attached: ScreenCluster | null = null;
      for (const c of out) {
        const dx = c.sx - item.sx;
        const dy = c.sy - item.sy;
        if (Math.hypot(dx, dy) <= mergeRadiusPx) {
          attached = c;
          break;
        }
      }
      if (attached) {
        const prevW = attached.totalCount;
        const newW = prevW + item.ps.totalWeight;
        attached.sx = (attached.sx * prevW + item.sx * item.ps.totalWeight) / newW;
        attached.sy = (attached.sy * prevW + item.sy * item.ps.totalWeight) / newW;
        attached.places.push(item.ps);
        attached.totalCount = newW;
        if (item.ps.place.id === selectedPlaceId) {
          attached.containsSelected = true;
        }
      } else {
        out.push({
          id: item.ps.place.id,
          sx: item.sx,
          sy: item.sy,
          places: [item.ps],
          primaryPlace: item.ps,
          totalCount: item.ps.totalWeight,
          containsSelected: item.ps.place.id === selectedPlaceId,
        });
      }
    }

    // Second pass: guarantee physical circle disjointness so numerals never overlap at any zoom
    const radiusForCount = (cnt: number) =>
      cnt <= 1 ? 11 : Math.min(27, Math.max(14, 12 + Math.log2(cnt + 1) * 3.1));

    let mergedAny = true;
    while (mergedAny && transform.k < 18) {
      mergedAny = false;
      for (let i = 0; i < out.length; i++) {
        for (let j = i + 1; j < out.length; j++) {
          const a = out[i];
          const b = out[j];
          const minSep =
            radiusForCount(a.totalCount) + radiusForCount(b.totalCount) + 3;
          if (Math.hypot(a.sx - b.sx, a.sy - b.sy) < minSep) {
            const nextW = a.totalCount + b.totalCount;
            a.sx = (a.sx * a.totalCount + b.sx * b.totalCount) / nextW;
            a.sy = (a.sy * a.totalCount + b.sy * b.totalCount) / nextW;
            a.places.push(...b.places);
            if (b.primaryPlace.totalWeight > a.primaryPlace.totalWeight) {
              a.primaryPlace = b.primaryPlace;
            }
            a.totalCount = nextW;
            if (b.containsSelected) a.containsSelected = true;
            out.splice(j, 1);
            mergedAny = true;
            break;
          }
        }
        if (mergedAny) break;
      }
    }

    return out;
  }, [placeStatsList, projection, transform, selectedPlaceId]);

  const activePlaceStats = selectedPlaceId
    ? placeStatsById.get(selectedPlaceId) || null
    : null;

  // Nearby places switcher list
  const nearbyPlaces = useMemo(() => {
    if (!activePlaceStats) return [];
    if (clusterContextIds.length > 1) {
      return clusterContextIds
        .map((id) => placeStatsById.get(id))
        .filter((ps): ps is PlaceStats => Boolean(ps));
    }
    // Also find geographically nearby places within ~1.4 degrees
    return placeStatsList.filter((ps) => {
      const dLat = ps.place.lat - activePlaceStats.place.lat;
      const dLng = ps.place.lng - activePlaceStats.place.lng;
      return Math.hypot(dLat, dLng) <= 1.35;
    });
  }, [activePlaceStats, clusterContextIds, placeStatsById, placeStatsList]);

  const handleClusterClick = (cluster: ScreenCluster) => {
    setDrawerFilter('');
    setNearbyMenuOpen(false);
    setClusterContextIds(cluster.places.map((p) => p.place.id));
    lastFocusedPlaceRef.current = cluster.primaryPlace.place.id;
    onSelectPlace(cluster.primaryPlace.place.id);

    if (
      cluster.places.length > 1 &&
      transform.k < 10 &&
      svgRef.current &&
      zoomBehaviorRef.current
    ) {
      const pt = projection([
        cluster.primaryPlace.place.lng,
        cluster.primaryPlace.place.lat,
      ]);
      if (pt) {
        const nextK = Math.min(16, Math.max(4.8, transform.k * 2.6));
        const tx = (viewport.w - 440) / 2 - pt[0] * nextK;
        const ty = viewport.h / 2 - pt[1] * nextK;
        (select(svgRef.current) as any)
          .transition()
          .duration(440)
          .call(
            zoomBehaviorRef.current.transform,
            zoomIdentity.translate(tx, ty).scale(nextK)
          );
      }
    }
  };

  return (
    <div className="canvas-viewport" style={{ background: '#E2EBEF' }}>
      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        style={{ display: 'block', width: '100%', height: '100%' }}
        onClick={() => {
          setNearbyMenuOpen(false);
        }}
      >
        {/* Vector Geography Layer */}
        <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.k})`}>
          <path
            d={landPathD}
            fill="#FAF9F5"
            stroke="#D8D3C8"
            strokeWidth={0.75 / transform.k}
          />
          <path
            d={usStateBordersD}
            fill="none"
            stroke="#E0DCD2"
            strokeWidth={0.65 / transform.k}
          />
          <path
            d={countryBordersD}
            fill="none"
            stroke="#D1CCC0"
            strokeWidth={0.85 / transform.k}
          />
        </g>

        {/* Screen-Space Clustered Archival Count Bubbles */}
        <g>
          {(() => {
            const getClusterLabel = (cluster: ScreenCluster) => {
              const p0 = cluster.primaryPlace.place;
              const isNonUS =
                p0.country &&
                p0.country !== 'United States' &&
                p0.country !== 'USA';
              const cleanFirst = p0.name
                .replace(/\s*\([^)]*\)/g, '')
                .split('/')[0]
                .split(',')[0]
                .trim();
              if (cluster.places.length > 1 && transform.k < 2.4) {
                if (isNonUS) {
                  return cleanFirst.toLowerCase() === p0.country.toLowerCase()
                    ? p0.country
                    : `${cleanFirst}, ${p0.country}`;
                }
                return (
                  (p0.region || p0.name)
                    .replace(/\s*\([^)]*\)/g, '')
                    .split('/')[0]
                    .split(',')[0]
                    .trim()
                );
              }
              if (isNonUS && transform.k < 2.4) {
                return cleanFirst.toLowerCase() === p0.country.toLowerCase()
                  ? p0.country
                  : `${cleanFirst}, ${p0.country}`;
              }
              return cleanFirst;
            };

            const getClusterRadius = (count: number) =>
              count <= 1
                ? 11
                : Math.min(27, Math.max(14, 12 + Math.log2(count + 1) * 3.1));

            // Determine non-overlapping label visibility prioritizing active & highest-weight hubs
            const priorityOrder = [...clusters].sort((a, b) => {
              if (a.containsSelected !== b.containsSelected) {
                return a.containsSelected ? -1 : 1;
              }
              return b.totalCount - a.totalCount;
            });

            const placedLabels: Array<{
              sx: number;
              sy: number;
              lx: number;
              ly: number;
              halfW: number;
            }> = [];
            const labelOffsetYById = new Map<string, number>();

            const hitsOtherCircleOrLabel = (
              ownerId: string,
              lx: number,
              ly: number,
              halfW: number
            ): boolean => {
              // 1. Check collision against every OTHER visible marker circle (cx, cy, r + 4)
              for (const other of clusters) {
                if (other.id === ownerId) continue;
                const oRad = getClusterRadius(other.totalCount) + 4;
                const nearX = Math.max(
                  lx - halfW - 4,
                  Math.min(other.sx, lx + halfW + 4)
                );
                const nearY = Math.max(ly - 8.5, Math.min(other.sy, ly + 8.5));
                if (Math.hypot(other.sx - nearX, other.sy - nearY) < oRad) {
                  return true;
                }
              }
              // 2. Check collision against already-placed higher-priority text labels
              for (const p of placedLabels) {
                if (
                  Math.abs(ly - p.ly) < 16 &&
                  Math.abs(lx - p.lx) < halfW + p.halfW + 7
                ) {
                  return true;
                }
              }
              return false;
            };

            for (const c of priorityOrder) {
              const lbl = getClusterLabel(c);
              const rad = getClusterRadius(c.totalCount);
              const lx = c.sx;
              const halfW = Math.max(34, lbl.length * 3.6);
              const belowOffsetY = rad + 14;
              const aboveOffsetY = -(rad + 11);

              if (!hitsOtherCircleOrLabel(c.id, lx, c.sy + belowOffsetY, halfW)) {
                labelOffsetYById.set(c.id, belowOffsetY);
                placedLabels.push({
                  sx: c.sx,
                  sy: c.sy,
                  lx,
                  ly: c.sy + belowOffsetY,
                  halfW,
                });
              } else if (
                !hitsOtherCircleOrLabel(c.id, lx, c.sy + aboveOffsetY, halfW)
              ) {
                labelOffsetYById.set(c.id, aboveOffsetY);
                placedLabels.push({
                  sx: c.sx,
                  sy: c.sy,
                  lx,
                  ly: c.sy + aboveOffsetY,
                  halfW,
                });
              } else if (c.containsSelected) {
                labelOffsetYById.set(c.id, belowOffsetY);
                placedLabels.push({
                  sx: c.sx,
                  sy: c.sy,
                  lx,
                  ly: c.sy + belowOffsetY,
                  halfW,
                });
              }
            }

            return clusters.map((cluster) => {
              const count = cluster.totalCount;
              const radius = getClusterRadius(count);
              const isActive = cluster.containsSelected;
              const label = getClusterLabel(cluster);
              const labelOffsetY = labelOffsetYById.get(cluster.id);

              return (
                <g
                  key={cluster.id}
                  className="place-cluster-bubble"
                  data-place-id={cluster.primaryPlace.place.id}
                  transform={`translate(${cluster.sx.toFixed(1)}, ${cluster.sy.toFixed(
                    1
                  )})`}
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleClusterClick(cluster);
                  }}
                >
                  <title>{`${label} (${count})`}</title>
                  <circle
                    r={radius}
                    fill={isActive ? '#7C5836' : '#3A4342'}
                    stroke="#FFFFFF"
                    strokeWidth={2.5}
                    style={{
                      filter: 'drop-shadow(0 2px 6px rgba(20, 22, 22, 0.2))',
                      transition: 'fill 160ms ease-out',
                    }}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{
                      fontFamily: 'var(--font-sans)',
                      fontSize: radius >= 18 ? 12 : 10.5,
                      fontWeight: 600,
                      fill: '#FFFFFF',
                      fontVariantNumeric: 'tabular-nums',
                      pointerEvents: 'none',
                    }}
                  >
                    {count}
                  </text>
                  {labelOffsetY !== undefined && (
                    <text
                      y={labelOffsetY}
                      textAnchor="middle"
                      style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: 12,
                        fontWeight: isActive ? 600 : 500,
                        fill: '#262523',
                        paintOrder: 'stroke',
                        stroke: 'rgba(250, 249, 245, 0.9)',
                        strokeWidth: 3.2,
                        strokeLinejoin: 'round',
                        pointerEvents: 'none',
                      }}
                    >
                      {label}
                    </text>
                  )}
                </g>
              );
            });
          })()}
        </g>
      </svg>

      {/* Subtle Cartographic Attribution */}
      <div
        style={{
          position: 'fixed',
          bottom: 10,
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: 11,
          color: '#7E8688',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        Natural Earth · US Census Cartography
      </div>

      {/* Right Place Inspector Drawer */}
      {activePlaceStats && (
        <>
          <div className="drawer-right-gutter-mask" />
          <aside
            className="right-drawer"
            aria-label={`Place details for ${activePlaceStats.place.name}`}
          >
          <div className="drawer-header">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 10,
              }}
            >
              {nearbyPlaces.length > 1 ? (
                <div style={{ position: 'relative' }}>
                  <button
                    type="button"
                    onClick={() => setNearbyMenuOpen(!nearbyMenuOpen)}
                    style={{
                      border: 'none',
                      background: 'var(--bg-stone-soft)',
                      padding: '5px 10px',
                      borderRadius: 999,
                      fontSize: 12.5,
                      color: 'var(--ink-secondary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                    }}
                  >
                    <span>{nearbyPlaces.length} nearby places</span>
                    <ChevronDown size={13} />
                  </button>
                  {nearbyMenuOpen && (
                    <div className="popover-menu down-left" style={{ minWidth: 230 }}>
                      {nearbyPlaces.map((np) => (
                        <button
                          key={np.place.id}
                          type="button"
                          className={`popover-item ${
                            np.place.id === activePlaceStats.place.id ? 'selected' : ''
                          }`}
                          onClick={() => {
                            setNearbyMenuOpen(false);
                            onSelectPlace(np.place.id);
                          }}
                        >
                          <span>{np.place.name}</span>
                          <span
                            className="tabular-nums"
                            style={{ fontSize: 12, color: 'var(--ink-muted)' }}
                          >
                            {np.people.length}p · {np.events.length}e
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <span />
              )}

              <button
                type="button"
                className="icon-ghost-btn"
                aria-label="Close place inspector"
                onClick={() => onSelectPlace(null)}
              >
                <X size={16} />
              </button>
            </div>

            <h2
              className="person-drawer-title"
              style={{ fontSize: 30, marginBottom: 5 }}
            >
              {activePlaceStats.place.name}
            </h2>
            <div
              className="tabular-nums"
              style={{
                fontSize: 13.5,
                color: 'var(--ink-secondary)',
                marginBottom: 4,
              }}
            >
              {activePlaceStats.place.region || activePlaceStats.place.country}
              {activePlaceStats.minYear
                ? activePlaceStats.maxYear &&
                  activePlaceStats.maxYear !== activePlaceStats.minYear
                  ? ` · ${activePlaceStats.minYear} - ${activePlaceStats.maxYear}`
                  : ` · ${activePlaceStats.minYear}`
                : ''}
            </div>
            <div
              className="tabular-nums"
              style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}
            >
              {activePlaceStats.people.length}{' '}
              {activePlaceStats.people.length === 1 ? 'person' : 'people'} ·{' '}
              {activePlaceStats.events.length}{' '}
              {activePlaceStats.events.length === 1 ? 'event' : 'events'}
              {activePlaceStats.artifacts.length > 0
                ? ` · ${activePlaceStats.artifacts.length} ${
                    activePlaceStats.artifacts.length === 1 ? 'image' : 'images'
                  }`
                : ''}
            </div>
          </div>

          <div className="drawer-body">
            {activePlaceStats.place.summary && (
              <p
                style={{
                  fontSize: 13.5,
                  lineHeight: 1.58,
                  color: 'var(--ink-secondary)',
                  margin: '0 0 16px',
                }}
              >
                {renderInlineMarkdown(activePlaceStats.place.summary)}
              </p>
            )}

            {activePlaceStats.artifacts.length > 0 && (
              <div className="artifact-strip" style={{ marginBottom: 18 }}>
                {activePlaceStats.artifacts.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    className="artifact-thumb-card"
                    style={{ width: 148, height: 100 }}
                    onClick={() => onOpenArtifact(art.id)}
                  >
                    <img
                      src={art.thumbnailUrl || art.imageUrl}
                      alt={art.title}
                      loading="lazy"
                      decoding="async"
                    />
                  </button>
                ))}
              </div>
            )}

            <div
              className="drawer-section-heading"
              style={{ marginTop: 4, marginBottom: 10 }}
            >
              <span>People &amp; events</span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--bg-stone-soft)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 10,
                padding: '8px 12px',
                marginBottom: 14,
              }}
            >
              <Search size={14} color="#8F8A81" />
              <input
                type="text"
                placeholder="Filter by name, year or event"
                value={drawerFilter}
                onChange={(e) => setDrawerFilter(e.target.value)}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  width: '100%',
                  fontSize: 13,
                }}
              />
            </div>

            {/* People grouped with their chronological events at this place */}
            <div>
              {activePlaceStats.people
                .filter((person) => {
                  const q = drawerFilter.trim().toLowerCase();
                  if (!q) return true;
                  const pEvs = activePlaceStats.events.filter(
                    (e) =>
                      e.personId === person.id ||
                      e.relatedPersonIds?.includes(person.id)
                  );
                  return (
                    person.displayName.toLowerCase().includes(q) ||
                    pEvs.some(
                      (e) =>
                        e.title.toLowerCase().includes(q) ||
                        (e.dateLabel || '').toLowerCase().includes(q)
                    )
                  );
                })
                .map((person) => {
                  const pEvs = activePlaceStats.events.filter(
                    (e) =>
                      e.personId === person.id ||
                      e.relatedPersonIds?.includes(person.id)
                  );

                  return (
                    <div
                      key={person.id}
                      style={{
                        padding: '12px 0',
                        borderBottom: '1px solid var(--border-hairline)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPerson(person.id)}
                        style={{
                          width: '100%',
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 11,
                          }}
                        >
                          <div className="monogram-avatar sm">
                            {getInitials(person)}
                          </div>
                          <div>
                            <div
                              style={{
                                fontSize: 14,
                                fontWeight: 600,
                                color: 'var(--ink-primary)',
                              }}
                            >
                              {person.displayName}
                            </div>
                            <div
                              style={{
                                fontSize: 12,
                                color: 'var(--ink-muted)',
                              }}
                            >
                              {getRelationshipLabel(person, peopleById)}
                            </div>
                          </div>
                        </div>
                        <ChevronRight size={15} color="#8F8A81" />
                      </button>

                      {pEvs.length > 0 && (
                        <div
                          style={{
                            paddingLeft: 45,
                            marginTop: 8,
                            display: 'grid',
                            gap: 6,
                          }}
                        >
                          {pEvs.map((ev) => (
                            <div key={ev.id}>
                              <div
                                className="tabular-nums"
                                style={{
                                  fontSize: 12.5,
                                  color: 'var(--ink-primary)',
                                }}
                              >
                                {ev.dateLabel || (ev.year != null ? String(ev.year) : '')} · {renderInlineMarkdown(ev.title)}
                              </div>
                              {ev.placeLabel && (
                                <div
                                  style={{
                                    fontSize: 12,
                                    color: 'var(--ink-muted)',
                                  }}
                                >
                                  {ev.placeLabel}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </aside>
        </>
      )}
    </div>
  );
};
