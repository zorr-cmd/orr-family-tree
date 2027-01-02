import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, ExternalLink, FileText, Search } from 'lucide-react';
import {
  Artifact,
  ArtifactsSubMode,
  ArtifactType,
  Person,
  TreeDataset,
} from '../types';

interface ArtifactsViewProps {
  dataset: TreeDataset;
  subMode: ArtifactsSubMode;
  typeFilter: ArtifactType | 'all';
  galleryZoomPct: number;
  onOpenArtifact: (artifactId: string) => void;
  onSelectPerson: (personId: string) => void;
}

const TYPE_DISPLAY: Record<ArtifactType, string> = {
  census: 'Census',
  vital: 'Vital record',
  newspaper: 'Newspaper',
  obituary: 'Obituary',
  'county-history': 'County history',
  directory: 'City directory',
  military: 'Military / Patent',
  map: 'Historical map',
  photo: 'Photograph',
  parish: 'Parish register',
  'archive-extract': 'Archival extract',
};

const PAGE_SIZE = 96;

export const ArtifactsView: React.FC<ArtifactsViewProps> = ({
  dataset,
  subMode,
  typeFilter,
  galleryZoomPct,
  onOpenArtifact,
  onSelectPerson,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPage(1);
  }, [typeFilter, searchQuery, subMode, dataset.artifacts.length]);

  const peopleById = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of dataset.people) m.set(p.id, p);
    return m;
  }, [dataset.people]);

  const artifactSearchMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of dataset.artifacts) {
      const personNames = (a.personIds || [])
        .map((pid) => peopleById.get(pid)?.displayName || '')
        .join(' ');
      map.set(
        a.id,
        `${a.title} ${a.dateLabel || ''} ${a.placeLabel || ''} ${
          a.citation || ''
        } ${personNames}`.toLowerCase()
      );
    }
    return map;
  }, [dataset.artifacts, peopleById]);

  const filteredArtifacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dataset.artifacts.filter((a) => {
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (!q) return true;
      return (artifactSearchMap.get(a.id) || '').includes(q);
    });
  }, [dataset.artifacts, typeFilter, searchQuery, artifactSearchMap]);

  const totalPages = Math.max(1, Math.ceil(filteredArtifacts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pagedArtifacts = filteredArtifacts.slice(startIdx, startIdx + PAGE_SIZE);
  const goToPage = (next: number) => {
    const clamped = Math.max(1, Math.min(totalPages, next));
    setPage(clamped);
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderPaginationBar = (compact = false) =>
    totalPages > 1 ? (
    <div
      role="navigation"
      aria-label="Artifact pagination"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        maxWidth: 1220,
        margin: compact ? '0 auto 14px' : '24px auto 8px',
        padding: compact ? '6px 14px' : '10px 16px',
        background: 'var(--bg-stone)',
        border: '1px solid var(--border-hairline)',
        borderRadius: 999,
        fontSize: compact ? 12.5 : 13,
        color: 'var(--ink-secondary)',
      }}
    >
      <span className="tabular-nums">
        Showing {(startIdx + 1).toLocaleString()}-
        {Math.min(startIdx + PAGE_SIZE, filteredArtifacts.length).toLocaleString()} of{' '}
        {filteredArtifacts.length.toLocaleString()}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button
          type="button"
          className="btn-stone"
          disabled={safePage <= 1}
          onClick={() => goToPage(safePage - 1)}
          style={{
            padding: compact ? '3px 10px' : '5px 12px',
            fontSize: compact ? 12 : 12.5,
            opacity: safePage <= 1 ? 0.45 : 1,
            cursor: safePage <= 1 ? 'default' : 'pointer',
          }}
        >
          Previous
        </button>
        <span className="tabular-nums" style={{ fontWeight: 500, color: 'var(--ink-primary)' }}>
          Page {safePage} of {totalPages}
        </span>
        <button
          type="button"
          className="btn-stone"
          disabled={safePage >= totalPages}
          onClick={() => goToPage(safePage + 1)}
          style={{
            padding: compact ? '3px 10px' : '5px 12px',
            fontSize: compact ? 12 : 12.5,
            opacity: safePage >= totalPages ? 0.45 : 1,
            cursor: safePage >= totalPages ? 'default' : 'pointer',
          }}
        >
          Next
        </button>
      </div>
    </div>
    ) : null;

  const colMinWidth = Math.round(215 * (galleryZoomPct / 100));
  const maxImgHeight = Math.round(265 * (galleryZoomPct / 100));

  if (dataset.artifacts.length === 0) {
    return (
      <div
        className="scrollable-view"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            maxWidth: 460,
            textAlign: 'center',
            padding: '36px 28px',
            background: 'rgba(255,255,255,0.7)',
            border: '1px solid var(--border-hairline)',
            borderRadius: 18,
          }}
        >
          <FileText
            size={28}
            color="#7C5836"
            style={{ marginBottom: 12 }}
          />
          <h2
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: 24,
              fontWeight: 400,
              margin: '0 0 8px',
            }}
          >
            Harvesting Primary Archival Scans
          </h2>
          <p
            style={{
              fontSize: 14,
              lineHeight: 1.6,
              color: 'var(--ink-muted)',
              margin: 0,
            }}
          >
            High-resolution census sheets, Vermilion &amp; Coshocton county
            histories, mortuary registers, historical maps, and obituaries
            appear here automatically as archival verification waves complete.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="scrollable-edge-fade-top" aria-hidden="true" />
      <div className="scrollable-edge-fade-bottom" aria-hidden="true" />
      <div className="scrollable-view" ref={scrollRef}>
      {subMode === 'gallery' ? (
        <>
        {renderPaginationBar(true)}
        <div
          className="artifacts-gallery-grid"
          style={{
            gridTemplateColumns: `repeat(auto-fill, minmax(${Math.max(
              130,
              colMinWidth
            )}px, 1fr))`,
          }}
        >
          {pagedArtifacts.map((art) => (
            <button
              key={art.id}
              type="button"
              className="museum-specimen-btn"
              onClick={() => onOpenArtifact(art.id)}
            >
              <div className="museum-specimen-frame">
                <img
                  src={art.thumbnailUrl || art.imageUrl}
                  alt={art.title}
                  loading="lazy"
                  decoding="async"
                  style={{ maxHeight: maxImgHeight }}
                />
              </div>
              <div className="museum-specimen-caption">
                <div>{art.title}</div>
                <div
                  style={{
                    fontFamily: 'var(--font-sans)',
                    fontStyle: 'normal',
                    fontSize: 11.5,
                    color: 'var(--ink-faint)',
                    marginTop: 2,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {art.dateLabel || (art.year != null ? String(art.year) : '')}
                  {art.pinpoints?.length
                    ? ` · ${art.pinpoints.length} ${
                        art.pinpoints.length === 1 ? 'pinpoint' : 'pinpoints'
                      }`
                    : ''}
                </div>
              </div>
            </button>
          ))}
        </div>
        {renderPaginationBar(false)}
        </>
      ) : (
        <div style={{ maxWidth: 1220, margin: '0 auto' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
              marginBottom: 16,
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 24,
                color: 'var(--ink-primary)',
              }}
            >
              Archival Document Register ({filteredArtifacts.length.toLocaleString()})
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: '#FFFFFF',
                border: '1px solid var(--border-hairline)',
                borderRadius: 999,
                padding: '7px 14px',
                width: 300,
              }}
            >
              <Search size={14} color="#8F8A81" />
              <input
                type="text"
                placeholder="Filter by title, person, place, year..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  width: '100%',
                  fontSize: 13,
                }}
              />
            </div>
          </div>

          {renderPaginationBar(true)}

          <div className="archival-index-table-wrap">
            <table className="archival-table">
              <thead>
                <tr>
                  <th style={{ width: 64 }}>No.</th>
                  <th style={{ width: 72 }}>Scan</th>
                  <th style={{ width: 130 }}>Date</th>
                  <th>Document &amp; Repository</th>
                  <th style={{ width: 130 }}>Category</th>
                  <th style={{ width: 220 }}>Linked individuals</th>
                  <th style={{ width: 95 }}>Pinpoints</th>
                </tr>
              </thead>
              <tbody>
                {pagedArtifacts.map((art, i) => {
                  const numStr = String(art.number || startIdx + i + 1).padStart(3, '0');
                  const linkedPeople = (art.personIds || [])
                    .map((pid) => peopleById.get(pid))
                    .filter((p): p is Person => Boolean(p));

                  return (
                    <tr key={art.id} onClick={() => onOpenArtifact(art.id)}>
                      <td
                        className="tabular-nums"
                        style={{ color: 'var(--ink-muted)', fontWeight: 500 }}
                      >
                        {numStr}
                      </td>
                      <td>
                        <div
                          style={{
                            width: 46,
                            height: 46,
                            borderRadius: 6,
                            border: '1px solid var(--border-hairline)',
                            background: '#FFFFFF',
                            overflow: 'hidden',
                          }}
                        >
                          <img
                            src={art.thumbnailUrl || art.imageUrl}
                            alt={art.title}
                            loading="lazy"
                            decoding="async"
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                            }}
                          />
                        </div>
                      </td>
                      <td
                        className="tabular-nums"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        {art.dateLabel || (art.year != null ? String(art.year) : '')}
                      </td>
                      <td>
                        <div
                          style={{
                            fontFamily: 'var(--font-serif)',
                            fontSize: 16,
                            color: 'var(--ink-primary)',
                            marginBottom: 2,
                          }}
                        >
                          {art.title}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--ink-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <span>
                            {art.placeLabel ? `${art.placeLabel} · ` : ''}
                            {art.citation}
                          </span>
                          {art.sourceUrl && (
                            <ExternalLink size={11} color="#3A6B74" />
                          )}
                        </div>
                      </td>
                      <td style={{ color: 'var(--ink-secondary)', fontSize: 12.5 }}>
                        {TYPE_DISPLAY[art.type] || art.type}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {linkedPeople.slice(0, 3).map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => onSelectPerson(p.id)}
                              style={{
                                border: '1px solid var(--border-hairline)',
                                background: '#FFFFFF',
                                borderRadius: 999,
                                padding: '2px 9px',
                                fontSize: 12,
                                cursor: 'pointer',
                              }}
                            >
                              {p.displayName}
                            </button>
                          ))}
                          {linkedPeople.length > 3 && (
                            <span
                              style={{
                                fontSize: 12,
                                color: 'var(--ink-muted)',
                                alignSelf: 'center',
                              }}
                            >
                              +{linkedPeople.length - 3}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                        {art.pinpoints?.length ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            <Crosshair size={13} color="#7C5836" />
                            {art.pinpoints.length}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {renderPaginationBar(false)}
        </div>
      )}
      </div>
    </>
  );
};
