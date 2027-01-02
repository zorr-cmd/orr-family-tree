import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Crosshair,
  ExternalLink,
  Info,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { Artifact, ArtifactPinpoint, Person, TreeDataset } from '../types';
import { formatLifespan, getInitials, getRelationshipLabel } from '../utils/genealogy';

interface ForensicLightboxProps {
  artifactId: string;
  initialCropBbox?: [number, number, number, number];
  dataset: TreeDataset;
  onClose: () => void;
  onChangeArtifact: (artifactId: string) => void;
  onSelectPerson: (personId: string) => void;
}

export const ForensicLightbox: React.FC<ForensicLightboxProps> = ({
  artifactId,
  initialCropBbox,
  dataset,
  onClose,
  onChangeArtifact,
  onSelectPerson,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgWrapRef = useRef<HTMLDivElement | null>(null);

  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [fullTextMode, setFullTextMode] = useState(false);
  const [langMode, setLangMode] = useState<'english' | 'original'>('english');

  // Pan & Zoom state for primary document
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; px: number; py: number }>({
    x: 0,
    y: 0,
    px: 0,
    py: 0,
  });

  const [activePinpointId, setActivePinpointId] = useState<string | null>(null);
  const [customHighlightBbox, setCustomHighlightBbox] = useState<
    [number, number, number, number] | null
  >(null);

  // Side-by-side Compare state
  const [compareArtifactId, setCompareArtifactId] = useState<string | null>(null);
  const [compareScale, setCompareScale] = useState(1);
  const [comparePan, setComparePan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [compareDragging, setCompareDragging] = useState(false);
  const compareDragRef = useRef<{ x: number; y: number; px: number; py: number }>({
    x: 0,
    y: 0,
    px: 0,
    py: 0,
  });

  const artifacts = dataset.artifacts;
  const currentIndex = useMemo(
    () => Math.max(0, artifacts.findIndex((a) => a.id === artifactId)),
    [artifacts, artifactId]
  );
  const artifact: Artifact | undefined = artifacts[currentIndex];

  const artifactsById = useMemo(() => {
    const m = new Map<string, Artifact>();
    for (const a of artifacts) m.set(a.id, a);
    return m;
  }, [artifacts]);

  const peopleById = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of dataset.people) m.set(p.id, p);
    return m;
  }, [dataset.people]);

  const compareArtifact = compareArtifactId
    ? artifactsById.get(compareArtifactId) || null
    : null;

  // Reset the selection when navigating, including links from the chronicle.
  useLayoutEffect(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
    setActivePinpointId(null);
    setCustomHighlightBbox(initialCropBbox ?? null);
    setFullTextMode(false);
    setLangMode('english');
  }, [artifactId, initialCropBbox]);

  const activePinpoint = artifact?.pinpoints?.find((p) => p.id === activePinpointId);
  const activeBbox = activePinpoint?.bbox ?? customHighlightBbox;
  const preferredZoom = activePinpoint ? activePinpoint.zoomLevel : 3.2;

  // Fit the whole selection, even if the image loads late or the inspector resizes.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const wrap = imgWrapRef.current;
    if (!stage || !wrap || !activeBbox) return;
    const [bx, by, bw, bh] = activeBbox;
    if (bw <= 0 || bh <= 0) return;
    const fit = () => {
      const width = wrap.offsetWidth;
      const height = wrap.offsetHeight;
      if (!width || !height || !stage.clientWidth || !stage.clientHeight) return;
      const autoZoom = Math.min(5.6, Math.max(2.6, 0.58 / Math.max(0.08, bw, bh * 0.75)));
      // Reserve room for both navigation arrows and the highlight border.
      const margin = compareArtifact || artifacts.length < 2 ? 16 : 60;
      const availableWidth = stage.clientWidth - 2 * Math.min(margin, stage.clientWidth / 4);
      const availableHeight = stage.clientHeight - 2 * Math.min(16, stage.clientHeight / 4);
      const zoom = Math.min(preferredZoom || autoZoom, availableWidth / (bw * width), availableHeight / (bh * height));
      setScale(zoom);
      setPan({
        x: (0.5 - bx - bw / 2) * width * zoom,
        y: (0.5 - by - bh / 2) * height * zoom,
      });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [activeBbox, preferredZoom, compareArtifact, artifacts.length]);

  // Keyboard navigation (Esc, Left, Right)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && artifacts.length > 1) {
        const prevIdx = (currentIndex - 1 + artifacts.length) % artifacts.length;
        onChangeArtifact(artifacts[prevIdx].id);
      } else if (e.key === 'ArrowRight' && artifacts.length > 1) {
        const nextIdx = (currentIndex + 1) % artifacts.length;
        onChangeArtifact(artifacts[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [artifacts, currentIndex, onChangeArtifact, onClose]);

  if (!artifact) return null;

  const handlePinpointClick = (pp: ArtifactPinpoint) => {
    if (activePinpointId === pp.id) {
      setActivePinpointId(null);
      setCustomHighlightBbox(null);
      setScale(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    setActivePinpointId(pp.id);
    setCustomHighlightBbox(null);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
    setScale((prev) => Math.min(8, Math.max(0.5, prev * factor)));
  };

  const toggleCompareDefault = () => {
    if (compareArtifactId) {
      setCompareArtifactId(null);
      return;
    }
    const candidateId =
      artifact.compareIds?.find((id) => artifactsById.has(id)) ||
      artifacts.find((a) => a.id !== artifact.id)?.id ||
      null;
    if (candidateId) {
      setCompareArtifactId(candidateId);
      setCompareScale(1);
      setComparePan({ x: 0, y: 0 });
    }
  };

  const linkedPeople = (artifact.personIds || [])
    .map((pid) => peopleById.get(pid))
    .filter((p): p is Person => Boolean(p));

  const compareCandidates = (artifact.compareIds || [])
    .map((cid) => artifactsById.get(cid))
    .filter((a): a is Artifact => Boolean(a));

  const getOriginalLanguageOptionLabel = (lang?: string): string => {
    const l = (lang || '').trim();
    if (/vietnamese/i.test(l)) {
      if (/^(english\s*\/\s*)?vietnamese$/i.test(l)) {
        return 'Tiếng Việt (Vietnamese)';
      }
      return `Tiếng Việt & Original (${l})`;
    }
    return `Original (${l || 'Verbatim'})`;
  };

  const activeParsedText =
    langMode === 'original' && artifact.parsedTextOriginal
      ? artifact.parsedTextOriginal
      : artifact.parsedTextEnglish;

  const counterStr = `${String(currentIndex + 1).padStart(3, '0')} / ${String(
    artifacts.length
  ).padStart(3, '0')}`;

  return (
    <div
      className="forensic-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={artifact.title}
    >
      {/* Top Bar */}
      <div className="lightbox-topbar">
        <div className="lightbox-counter">{counterStr}</div>

        <div className="lightbox-top-actions">
          {artifact.sourceUrl && (
            <a
              href={artifact.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="dark-circle-btn"
              title="Open original archival record"
              aria-label="Open original archival record"
            >
              <ExternalLink size={16} />
            </a>
          )}
          {artifacts.length > 1 && (
            <button
              id="lightbox-compare-toggle"
              type="button"
              className={`dark-circle-btn ${compareArtifact ? 'active' : ''}`}
              title="Side-by-side document compare"
              aria-label="Toggle side-by-side document comparison"
              onClick={toggleCompareDefault}
            >
              <Columns2 size={16} />
            </button>
          )}
          <button
            id="lightbox-inspector-toggle"
            type="button"
            className={`dark-circle-btn ${inspectorOpen ? 'active' : ''}`}
            title="Toggle forensic inspector"
            aria-label="Toggle forensic inspector"
            onClick={() => setInspectorOpen(!inspectorOpen)}
          >
            <Info size={16} />
          </button>
          <button
            id="lightbox-close-btn"
            type="button"
            className="dark-circle-btn"
            title="Close (Esc)"
            aria-label="Close lightbox"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="lightbox-workspace">
        {/* Primary Document Stage */}
        <div className="lightbox-stage-area">
          <div
            ref={stageRef}
            className="lightbox-pan-stage"
            onWheel={handleWheel}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              setIsDragging(true);
              dragStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                px: pan.x,
                py: pan.y,
              };
            }}
            onMouseMove={(e) => {
              if (!isDragging) return;
              setPan({
                x: dragStartRef.current.px + (e.clientX - dragStartRef.current.x),
                y: dragStartRef.current.py + (e.clientY - dragStartRef.current.y),
              });
            }}
            onMouseUp={() => setIsDragging(false)}
            onMouseLeave={() => setIsDragging(false)}
          >
            {artifacts.length > 1 && !compareArtifact && (
              <>
                <button
                  type="button"
                  className="dark-circle-btn lightbox-nav-arrow left"
                  aria-label="Previous document"
                  onClick={(e) => {
                    e.stopPropagation();
                    const prevIdx =
                      (currentIndex - 1 + artifacts.length) % artifacts.length;
                    onChangeArtifact(artifacts[prevIdx].id);
                  }}
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="dark-circle-btn lightbox-nav-arrow right"
                  aria-label="Next document"
                  onClick={(e) => {
                    e.stopPropagation();
                    const nextIdx = (currentIndex + 1) % artifacts.length;
                    onChangeArtifact(artifacts[nextIdx].id);
                  }}
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}

            <div
              ref={imgWrapRef}
              style={{
                position: 'relative',
                display: 'inline-block',
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
                transformOrigin: 'center center',
                transition: isDragging
                  ? 'none'
                  : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <img
                src={artifact.imageUrl}
                alt={artifact.title}
                draggable={false}
                style={{
                  display: 'block',
                  maxHeight: 'calc(100vh - 186px)',
                  maxWidth: compareArtifact ? '36vw' : 'clamp(40vw, calc(100vw - 560px), 58vw)',
                  width: 'auto',
                  height: 'auto',
                  boxShadow: '0 16px 56px rgba(0, 0, 0, 0.65)',
                }}
              />
              {activeBbox && (
                <div
                  className="pinpoint-bbox-highlight"
                  style={{
                    left: `${activeBbox[0] * 100}%`,
                    top: `${activeBbox[1] * 100}%`,
                    width: `${activeBbox[2] * 100}%`,
                    height: `${activeBbox[3] * 100}%`,
                  }}
                />
              )}
            </div>
          </div>

          {/* Stage Footer */}
          <div className="lightbox-footer">
            <div style={{ width: 112 }} />
            <div className="lightbox-caption-center">
              <h2 className="lightbox-serif-title">{artifact.title}</h2>
              <p className="lightbox-citation-line">
                {artifact.dateLabel || (artifact.year != null ? String(artifact.year) : '')}
                {artifact.placeLabel ? ` · ${artifact.placeLabel}` : ''}
                {artifact.citation ? ` · ${artifact.citation}` : ''}
              </p>
            </div>
            <div className="dark-zoom-pill">
              <button
                type="button"
                className="zoom-step-btn"
                style={{ color: '#D4CFC5' }}
                aria-label="Zoom out document"
                onClick={() => setScale((s) => Math.max(0.5, s / 1.25))}
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className="zoom-readout"
                style={{ color: '#F3F1EC' }}
                title="Reset document zoom"
                onClick={() => {
                  setScale(1);
                  setPan({ x: 0, y: 0 });
                  setActivePinpointId(null);
                  setCustomHighlightBbox(null);
                }}
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                className="zoom-step-btn"
                style={{ color: '#D4CFC5' }}
                aria-label="Zoom in document"
                onClick={() => setScale((s) => Math.min(8, s * 1.25))}
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Optional Split-Screen Secondary Compare Stage */}
        {compareArtifact && (
          <div
            className="lightbox-stage-area"
            style={{
              borderLeft: '1px solid rgba(255,255,255,0.1)',
              paddingLeft: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '0 8px 8px',
              }}
            >
              <select
                value={compareArtifact.id}
                onChange={(e) => {
                  setCompareArtifactId(e.target.value);
                  setCompareScale(1);
                  setComparePan({ x: 0, y: 0 });
                }}
                style={{
                  background: '#22211F',
                  color: '#F3F1EC',
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: 12.5,
                  maxWidth: '82%',
                }}
              >
                {artifacts
                  .filter((a) => a.id !== artifact.id)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      Compare: {a.title} ({a.dateLabel || (a.year != null ? String(a.year) : '')})
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="dark-circle-btn"
                style={{ width: 30, height: 30 }}
                title="Close comparison pane"
                onClick={() => setCompareArtifactId(null)}
              >
                <X size={14} />
              </button>
            </div>

            <div
              className="lightbox-pan-stage"
              onWheel={(e) => {
                e.preventDefault();
                const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
                setCompareScale((prev) => Math.min(8, Math.max(0.5, prev * factor)));
              }}
              onMouseDown={(e) => {
                if (e.button !== 0) return;
                setCompareDragging(true);
                compareDragRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  px: comparePan.x,
                  py: comparePan.y,
                };
              }}
              onMouseMove={(e) => {
                if (!compareDragging) return;
                setComparePan({
                  x:
                    compareDragRef.current.px +
                    (e.clientX - compareDragRef.current.x),
                  y:
                    compareDragRef.current.py +
                    (e.clientY - compareDragRef.current.y),
                });
              }}
              onMouseUp={() => setCompareDragging(false)}
              onMouseLeave={() => setCompareDragging(false)}
            >
              <div
                style={{
                  transform: `translate3d(${comparePan.x}px, ${comparePan.y}px, 0) scale(${compareScale})`,
                  transition: compareDragging ? 'none' : 'transform 260ms ease-out',
                }}
              >
                <img
                  src={compareArtifact.imageUrl}
                  alt={compareArtifact.title}
                  draggable={false}
                  style={{
                    display: 'block',
                    maxHeight: 'calc(100vh - 220px)',
                    maxWidth: '38vw',
                    width: 'auto',
                    height: 'auto',
                    boxShadow: '0 16px 48px rgba(0, 0, 0, 0.6)',
                  }}
                />
              </div>
            </div>

            <div className="lightbox-footer">
              <div className="lightbox-caption-center">
                <h3
                  className="lightbox-serif-title"
                  style={{ fontSize: 18 }}
                >
                  {compareArtifact.title}
                </h3>
                <p className="lightbox-citation-line">
                  {compareArtifact.dateLabel || (compareArtifact.year != null ? String(compareArtifact.year) : '')} · {compareArtifact.citation}
                </p>
              </div>
              <div className="dark-zoom-pill">
                <button
                  type="button"
                  className="zoom-readout"
                  style={{ color: '#F3F1EC' }}
                  onClick={() => {
                    setCompareScale(1);
                    setComparePan({ x: 0, y: 0 });
                  }}
                >
                  {Math.round(compareScale * 100)}%
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Right Dark Forensic Inspector */}
        {inspectorOpen && (
          <aside className="lightbox-inspector">
            {fullTextMode ? (
              <>
                <button
                  type="button"
                  onClick={() => setFullTextMode(false)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#B5B0A6',
                    padding: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  <ChevronLeft size={15} />
                  <span>Back to artifact</span>
                </button>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <h3
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: 24,
                      fontWeight: 400,
                      margin: 0,
                    }}
                  >
                    Parsed text
                  </h3>
                  {artifact.parsedTextOriginal && (
                    <select
                      value={langMode}
                      onChange={(e) =>
                        setLangMode(e.target.value as 'english' | 'original')
                      }
                      style={{
                        background: '#252422',
                        color: '#F3F1EC',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: 8,
                        padding: '4px 8px',
                        fontSize: 12.5,
                      }}
                    >
                      <option value="english">English</option>
                      <option value="original">
                        {getOriginalLanguageOptionLabel(artifact.language)}
                      </option>
                    </select>
                  )}
                </div>

                <div
                  style={{
                    fontSize: 13.5,
                    lineHeight: 1.65,
                    color: '#DCD8CF',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {activeParsedText}
                </div>
              </>
            ) : (
              <>
                <div>
                  <div style={{ fontSize: 12, color: '#9E9A91', marginBottom: 4 }}>
                    {artifact.type.replace('-', ' ')} · {artifact.dateLabel || (artifact.year != null ? String(artifact.year) : '')}
                  </div>
                  <h3
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: 24,
                      fontWeight: 400,
                      margin: '0 0 8px',
                      color: '#F5F3EE',
                    }}
                  >
                    {artifact.title}
                  </h3>
                  {activePinpoint && (
                    <p
                      style={{
                        margin: '0 0 6px',
                        fontSize: 13,
                        lineHeight: 1.55,
                        color: '#E8D5A7',
                        background: 'rgba(242, 204, 104, 0.09)',
                        border: '1px solid rgba(242, 204, 104, 0.25)',
                        padding: '9px 11px',
                        borderRadius: 10,
                      }}
                    >
                      {activePinpoint.description}
                    </p>
                  )}
                </div>

                {/* Interactive Pinpoint Zoom Buttons */}
                {artifact.pinpoints && artifact.pinpoints.length > 0 && (
                  <div style={{ display: 'grid', gap: 7 }}>
                    {artifact.pinpoints.map((pp) => {
                      const isAct = activePinpointId === pp.id;
                      return (
                        <button
                          key={pp.id}
                          type="button"
                          className={`pinpoint-row-btn ${isAct ? 'active' : ''}`}
                          onClick={() => handlePinpointClick(pp)}
                        >
                          <Crosshair
                            size={15}
                            color={isAct ? '#F2CC68' : '#B5B0A6'}
                            style={{ flexShrink: 0 }}
                          />
                          <span>{pp.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Cross-Document Compare Buttons */}
                {compareCandidates.length > 0 && (
                  <div style={{ display: 'grid', gap: 7 }}>
                    {compareCandidates.map((cand) => {
                      const isComp = compareArtifactId === cand.id;
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          className={`pinpoint-row-btn ${isComp ? 'active' : ''}`}
                          onClick={() => {
                            setCompareArtifactId(isComp ? null : cand.id);
                            setCompareScale(1);
                            setComparePan({ x: 0, y: 0 });
                          }}
                        >
                          <Columns2
                            size={15}
                            color={isComp ? '#F2CC68' : '#B5B0A6'}
                            style={{ flexShrink: 0 }}
                          />
                          <span>Compare · {cand.title}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Parsed Text Preview & Language Switcher */}
                {activeParsedText && (
                  <div
                    style={{
                      borderTop: '1px solid rgba(255,255,255,0.09)',
                      paddingTop: 14,
                      marginTop: 4,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 8,
                      }}
                    >
                      <span style={{ fontSize: 12.5, color: '#9E9A91' }}>
                        Parsed text
                      </span>
                      <select
                        aria-label="Transcription language"
                        value={langMode}
                        onChange={(e) =>
                          setLangMode(e.target.value as 'english' | 'original')
                        }
                        style={{
                          background: '#252422',
                          color: '#F3F1EC',
                          border: '1px solid rgba(255,255,255,0.12)',
                          borderRadius: 8,
                          padding: '3px 8px',
                          fontSize: 12,
                        }}
                      >
                        <option value="english">English</option>
                        {artifact.parsedTextOriginal && (
                          <option value="original">
                            {getOriginalLanguageOptionLabel(artifact.language)}
                          </option>
                        )}
                      </select>
                    </div>
                    <p
                      style={{
                        fontSize: 13,
                        lineHeight: 1.58,
                        color: '#D5D1C8',
                        margin: '0 0 8px',
                        display: '-webkit-box',
                        WebkitLineClamp: 5,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {activeParsedText}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFullTextMode(true)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#B5B0A6',
                        padding: 0,
                        fontSize: 12.5,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span>More</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>
                )}

                {/* Archival Source Citation */}
                <div
                  style={{
                    borderTop: '1px solid rgba(255,255,255,0.09)',
                    paddingTop: 14,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: '#9E9A91',
                      marginBottom: 5,
                    }}
                  >
                    Source
                  </div>
                  {artifact.sourceUrl ? (
                    <a
                      href={artifact.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        fontSize: 13,
                        lineHeight: 1.5,
                        color: '#E5E1D8',
                        textDecoration: 'underline',
                        textUnderlineOffset: 3,
                      }}
                    >
                      {artifact.citation}
                    </a>
                  ) : (
                    <div
                      style={{
                        fontSize: 13,
                        lineHeight: 1.5,
                        color: '#D5D1C8',
                      }}
                    >
                      {artifact.citation}
                    </div>
                  )}
                </div>

                {/* Linked People */}
                {linkedPeople.length > 0 && (
                  <div
                    style={{
                      borderTop: '1px solid rgba(255,255,255,0.09)',
                      paddingTop: 14,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        marginBottom: 8,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'var(--font-serif)',
                          fontSize: 19,
                          color: '#F5F3EE',
                        }}
                      >
                        Linked people
                      </span>
                      <span
                        className="tabular-nums"
                        style={{ fontSize: 12, color: '#9E9A91' }}
                      >
                        {linkedPeople.length}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gap: 6 }}>
                      {linkedPeople.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectPerson(p.id);
                          }}
                          style={{
                            width: '100%',
                            border: '1px solid rgba(255,255,255,0.07)',
                            background: '#242321',
                            borderRadius: 10,
                            padding: '8px 11px',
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
                              gap: 10,
                            }}
                          >
                            <div
                              className="monogram-avatar sm"
                              style={{
                                background: '#33312E',
                                color: '#D5D0C5',
                              }}
                            >
                              {getInitials(p)}
                            </div>
                            <div>
                              <div
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: 500,
                                  color: '#F3F1EC',
                                }}
                              >
                                {p.displayName}
                              </div>
                              <div
                                style={{
                                  fontSize: 11.5,
                                  color: '#9E9A91',
                                }}
                              >
                                {getRelationshipLabel(p, peopleById)}
                                {formatLifespan(p) ? ` · ${formatLifespan(p)}` : ''}
                              </div>
                            </div>
                          </div>
                          <ChevronRight size={14} color="#9E9A91" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
