import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileJson,
  FileText,
  Layers,
  Maximize2,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  ActiveTab,
  ArtifactsSubMode,
  ArtifactType,
  EraFilter,
  TimelineSubMode,
  TreeDataset,
  TreeLayoutMode,
} from '../types';

interface TopAndBottomChromeProps {
  dataset: TreeDataset;
  activeTab: ActiveTab;
  isRightDrawerOpen: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  // Tree controls
  maxGenerationsCap: number | 'all';
  onChangeMaxGenerationsCap: (val: number | 'all') => void;
  treeLayout: TreeLayoutMode;
  onChangeTreeLayout: (mode: TreeLayoutMode) => void;
  treeZoomPct: number;
  onTreeZoomIn: () => void;
  onTreeZoomOut: () => void;
  onTreeZoomReset: () => void;
  // Artifacts controls
  artifactsSubMode: ArtifactsSubMode;
  onChangeArtifactsSubMode: (mode: ArtifactsSubMode) => void;
  artifactTypeFilter: ArtifactType | 'all';
  onChangeArtifactTypeFilter: (t: ArtifactType | 'all') => void;
  galleryZoomPct: number;
  onGalleryZoomIn: () => void;
  onGalleryZoomOut: () => void;
  onGalleryZoomReset: () => void;
  // Timeline controls
  timelineSubMode: TimelineSubMode;
  onChangeTimelineSubMode: (mode: TimelineSubMode) => void;
  // Places controls
  placesEra: EraFilter;
  onChangePlacesEra: (era: EraFilter) => void;
  placesZoomPct: number;
  onPlacesZoomIn: () => void;
  onPlacesZoomOut: () => void;
  onPlacesZoomReset: () => void;
  // Global modals & exports
  onOpenSearch: () => void;
  onOpenAddModal: () => void;
  onExportGedcom: () => void;
  onExportMarkdown: () => void;
  onExportJson: () => void;
  onPrintChronicle: () => void;
  onRefreshData: () => void;
  onJumpToMethodology: () => void;
}

const ERA_LABELS: Record<EraFilter, string> = {
  all: 'All years',
  'pre-1800': 'Before 1800',
  '1800-1899': '1800 - 1899',
  '1900-1949': '1900 - 1949',
  '1950-2026': '1950 - 2026',
};

const ARTIFACT_TYPE_LABELS: Record<ArtifactType | 'all', string> = {
  all: 'All documents',
  census: 'Census',
  vital: 'Vital records',
  newspaper: 'Newspapers',
  obituary: 'Obituaries',
  'county-history': 'County histories',
  directory: 'Directories',
  military: 'Military & Patents',
  map: 'Historical maps',
  photo: 'Photographs',
  parish: 'Parish registers',
  'archive-extract': 'Archival extracts',
};

export const TopAndBottomChrome: React.FC<TopAndBottomChromeProps> = ({
  dataset,
  activeTab,
  isRightDrawerOpen,
  onSelectTab,
  maxGenerationsCap,
  onChangeMaxGenerationsCap,
  treeLayout,
  onChangeTreeLayout,
  treeZoomPct,
  onTreeZoomIn,
  onTreeZoomOut,
  onTreeZoomReset,
  artifactsSubMode,
  onChangeArtifactsSubMode,
  artifactTypeFilter,
  onChangeArtifactTypeFilter,
  galleryZoomPct,
  onGalleryZoomIn,
  onGalleryZoomOut,
  onGalleryZoomReset,
  timelineSubMode,
  onChangeTimelineSubMode,
  placesEra,
  onChangePlacesEra,
  placesZoomPct,
  onPlacesZoomIn,
  onPlacesZoomOut,
  onPlacesZoomReset,
  onOpenSearch,
  onOpenAddModal,
  onExportGedcom,
  onExportMarkdown,
  onExportJson,
  onPrintChronicle,
  onRefreshData,
  onJumpToMethodology,
}) => {
  const [openMenu, setOpenMenu] = useState<
    null | 'brand' | 'gens' | 'layout' | 'era' | 'download' | 'artType'
  >(null);
  const shellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!shellRef.current?.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const meta = dataset.meta || {};
  const actualMaxGen = meta.maxGeneration || 6;
  const genNum = maxGenerationsCap === 'all' ? actualMaxGen : maxGenerationsCap;
  const displayedGenLabel = isRightDrawerOpen
    ? `${genNum} gen.`
    : `${genNum} generations`;

  return (
    <div ref={shellRef}>
      {/* Top-Left: Family Tree Brand Dropdown */}
      <div className="chrome-top-left dropdown-anchor">
        <button
          id="brand-menu-button"
          type="button"
          className="floating-pill brand-pill-btn"
          onClick={() => setOpenMenu(openMenu === 'brand' ? null : 'brand')}
        >
          <span className="brand-wordmark">Family Tree</span>
          <ChevronDown size={14} color="#68645E" />
        </button>

        {openMenu === 'brand' && (
          <div className="popover-menu down-left brand-menu-card">
            <div style={{ padding: '2px 4px 6px' }}>
              <div
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 18,
                  fontWeight: 500,
                  color: 'var(--ink-primary)',
                }}
              >
                Orr &amp; Nguyen Family Archive
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                Primary-source genealogical record for Zachary Alan Orr
              </div>
            </div>

            <div className="brand-stats-grid">
              <div className="brand-stat-cell">
                <div className="brand-stat-val">{dataset.people.length}</div>
                <div className="brand-stat-lbl">
                  People ({meta.verifiedPeople ?? 0} verified)
                </div>
              </div>
              <div className="brand-stat-cell">
                <div className="brand-stat-val">{actualMaxGen}</div>
                <div className="brand-stat-lbl">Documented generations</div>
              </div>
              <div className="brand-stat-cell">
                <div className="brand-stat-val">{dataset.artifacts.length}</div>
                <div className="brand-stat-lbl">Primary artifacts</div>
              </div>
              <div className="brand-stat-cell">
                <div className="brand-stat-val">{dataset.places.length}</div>
                <div className="brand-stat-lbl">Geocoded places</div>
              </div>
            </div>

            <div className="popover-divider" />

            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setOpenMenu(null);
                onJumpToMethodology();
              }}
            >
              <span>Methodology &amp; Research Horizon</span>
              <FileText size={14} color="#68645E" />
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setOpenMenu(null);
                onExportGedcom();
              }}
            >
              <span>Export GEDCOM 5.5.1 (.ged)</span>
              <Download size={14} color="#68645E" />
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setOpenMenu(null);
                onExportJson();
              }}
            >
              <span>Export Archive Dataset (.json)</span>
              <FileJson size={14} color="#68645E" />
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setOpenMenu(null);
                onRefreshData();
              }}
            >
              <span>Sync latest research wave</span>
              <RefreshCw size={14} color="#68645E" />
            </button>
          </div>
        )}
      </div>

      {/* Top-Center: Contextual Sub-View Pill */}
      {activeTab === 'artifacts' && (
        <div className="chrome-top-center">
          <div className="floating-pill segmented-pill" role="tablist">
            <button
              id="artifacts-gallery-tab"
              type="button"
              className={`segmented-item ${artifactsSubMode === 'gallery' ? 'active' : ''}`}
              onClick={() => onChangeArtifactsSubMode('gallery')}
            >
              Gallery
            </button>
            <button
              id="artifacts-index-tab"
              type="button"
              className={`segmented-item ${artifactsSubMode === 'index' ? 'active' : ''}`}
              onClick={() => onChangeArtifactsSubMode('index')}
            >
              Index
            </button>
          </div>
        </div>
      )}

      {activeTab === 'timeline' && (
        <div className="chrome-top-center">
          <div className="floating-pill segmented-pill" role="tablist">
            <button
              id="timeline-stories-tab"
              type="button"
              className={`segmented-item ${timelineSubMode === 'stories' ? 'active' : ''}`}
              onClick={() => onChangeTimelineSubMode('stories')}
            >
              Stories
            </button>
            <button
              id="timeline-events-tab"
              type="button"
              className={`segmented-item ${timelineSubMode === 'events' ? 'active' : ''}`}
              onClick={() => onChangeTimelineSubMode('events')}
            >
              All events
            </button>
          </div>
        </div>
      )}

      {/* Top-Right: Search Cmd+K & Add Record + */}
      <div className="chrome-top-right">
        <button
          id="global-search-button"
          type="button"
          className="floating-pill search-pill-btn"
          onClick={onOpenSearch}
        >
          <Search size={15} color="#5C5852" />
          <span>Search</span>
          <span className="kbd-hint">&#8984;K</span>
        </button>

        <button
          id="add-record-button"
          type="button"
          className="floating-pill circle-pill-btn"
          aria-label="Add family person or record"
          title="Add person or life event"
          onClick={onOpenAddModal}
        >
          <Plus size={18} strokeWidth={1.8} />
        </button>
      </div>

      {/* Bottom-Left: 5-Tab Segmented Navigation */}
      <nav className="chrome-bottom-left" aria-label="Primary views">
        <div className="floating-pill segmented-pill">
          {(
            [
              ['tree', 'Tree'],
              ['artifacts', 'Artifacts'],
              ['timeline', 'Timeline'],
              ['places', 'Places'],
              ['summary', 'Summary'],
            ] as Array<[ActiveTab, string]>
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              id={`nav-tab-${tabKey}`}
              type="button"
              className={`segmented-item ${activeTab === tabKey ? 'active' : ''}`}
              onClick={() => {
                setOpenMenu(null);
                onSelectTab(tabKey);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      {/* Bottom-Right: Contextual Controls */}
      <div
        className={`chrome-bottom-right ${
          isRightDrawerOpen ? 'drawer-shifted' : ''
        }`}
      >
        {activeTab === 'tree' && (
          <>
            <div className="dropdown-anchor">
              <button
                id="generations-selector-btn"
                type="button"
                className="floating-pill control-pill-btn tabular-nums"
                onClick={() => setOpenMenu(openMenu === 'gens' ? null : 'gens')}
              >
                <Layers size={15} color="#5C5852" />
                <span>{displayedGenLabel}</span>
                <ChevronDown size={14} color="#68645E" />
              </button>
              {openMenu === 'gens' && (
                <div className="popover-menu up-right">
                  {(
                    [
                      ...[4, 6, 8, 10, 12, 14].filter((g) => g < actualMaxGen),
                      'all',
                    ] as Array<number | 'all'>
                  ).map((opt) => {
                    const isSelected = maxGenerationsCap === opt;
                    const lbl =
                      opt === 'all'
                        ? `All (${actualMaxGen} generations)`
                        : `${opt} generations`;
                    return (
                      <button
                        key={String(opt)}
                        type="button"
                        className={`popover-item ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          onChangeMaxGenerationsCap(opt);
                          setOpenMenu(null);
                        }}
                      >
                        <span>{lbl}</span>
                        {isSelected && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="dropdown-anchor">
              <button
                id="tree-layout-selector-btn"
                type="button"
                className="floating-pill control-pill-btn"
                onClick={() => setOpenMenu(openMenu === 'layout' ? null : 'layout')}
              >
                <Eye size={15} color="#5C5852" />
                <span>
                  {treeLayout === 'fan-compact'
                    ? 'Compact fan'
                    : treeLayout === 'fan'
                    ? 'Ahnentafel'
                    : 'Pedigree'}
                </span>
                <ChevronDown size={14} color="#68645E" />
              </button>
              {openMenu === 'layout' && (
                <div className="popover-menu up-right" style={{ minWidth: 214 }}>
                  <button
                    type="button"
                    className={`popover-item ${
                      treeLayout === 'fan-compact' ? 'selected' : ''
                    }`}
                    onClick={() => {
                      onChangeTreeLayout('fan-compact');
                      setOpenMenu(null);
                    }}
                  >
                    <span>Compact fan</span>
                    {treeLayout === 'fan-compact' && <Check size={14} />}
                  </button>
                  <button
                    type="button"
                    className={`popover-item ${treeLayout === 'fan' ? 'selected' : ''}`}
                    onClick={() => {
                      onChangeTreeLayout('fan');
                      setOpenMenu(null);
                    }}
                  >
                    <span>Strict Ahnentafel</span>
                    {treeLayout === 'fan' && <Check size={14} />}
                  </button>
                  <button
                    type="button"
                    className={`popover-item ${
                      treeLayout === 'pedigree' ? 'selected' : ''
                    }`}
                    onClick={() => {
                      onChangeTreeLayout('pedigree');
                      setOpenMenu(null);
                    }}
                  >
                    <span>Pedigree</span>
                    {treeLayout === 'pedigree' && <Check size={14} />}
                  </button>
                </div>
              )}
            </div>

            <div className="floating-pill zoom-pill">
              <button
                type="button"
                className="zoom-step-btn"
                aria-label="Zoom out"
                onClick={onTreeZoomOut}
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className="zoom-readout"
                title="Reset zoom"
                onClick={onTreeZoomReset}
              >
                {treeZoomPct}%
              </button>
              <button
                type="button"
                className="zoom-step-btn"
                aria-label="Zoom in"
                onClick={onTreeZoomIn}
              >
                <Plus size={14} />
              </button>
            </div>

            <button
              id="tree-fit-btn"
              type="button"
              className="floating-pill circle-pill-btn"
              aria-label="Fit tree to screen"
              title="Fit tree to screen"
              onClick={onTreeZoomReset}
            >
              <Maximize2 size={15} />
            </button>
          </>
        )}

        {activeTab === 'artifacts' && (
          <>
            <div className="dropdown-anchor">
              <button
                id="artifact-type-filter-btn"
                type="button"
                className="floating-pill control-pill-btn"
                onClick={() => setOpenMenu(openMenu === 'artType' ? null : 'artType')}
              >
                <span>{ARTIFACT_TYPE_LABELS[artifactTypeFilter]}</span>
                <ChevronDown size={14} color="#68645E" />
              </button>
              {openMenu === 'artType' && (
                <div className="popover-menu up-right">
                  {(Object.keys(ARTIFACT_TYPE_LABELS) as Array<ArtifactType | 'all'>).map(
                    (tKey) => (
                      <button
                        key={tKey}
                        type="button"
                        className={`popover-item ${
                          artifactTypeFilter === tKey ? 'selected' : ''
                        }`}
                        onClick={() => {
                          onChangeArtifactTypeFilter(tKey);
                          setOpenMenu(null);
                        }}
                      >
                        <span>{ARTIFACT_TYPE_LABELS[tKey]}</span>
                        {artifactTypeFilter === tKey && <Check size={14} />}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            {artifactsSubMode === 'gallery' && (
              <>
                <div className="floating-pill zoom-pill">
                  <button
                    type="button"
                    className="zoom-step-btn"
                    aria-label="Smaller thumbnails"
                    onClick={onGalleryZoomOut}
                  >
                    <Minus size={14} />
                  </button>
                  <button
                    type="button"
                    className="zoom-readout"
                    onClick={onGalleryZoomReset}
                  >
                    {galleryZoomPct}%
                  </button>
                  <button
                    type="button"
                    className="zoom-step-btn"
                    aria-label="Larger thumbnails"
                    onClick={onGalleryZoomIn}
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  className="floating-pill circle-pill-btn"
                  aria-label="Reset gallery scale"
                  onClick={onGalleryZoomReset}
                >
                  <Maximize2 size={15} />
                </button>
              </>
            )}
          </>
        )}

        {activeTab === 'places' && (
          <>
            <div className="dropdown-anchor">
              <button
                id="places-era-filter-btn"
                type="button"
                className="floating-pill control-pill-btn"
                onClick={() => setOpenMenu(openMenu === 'era' ? null : 'era')}
              >
                <Calendar size={15} color="#5C5852" />
                <span>{ERA_LABELS[placesEra]}</span>
                <ChevronDown size={14} color="#68645E" />
              </button>
              {openMenu === 'era' && (
                <div className="popover-menu up-right">
                  {(Object.keys(ERA_LABELS) as EraFilter[]).map((eKey) => (
                    <button
                      key={eKey}
                      type="button"
                      className={`popover-item ${placesEra === eKey ? 'selected' : ''}`}
                      onClick={() => {
                        onChangePlacesEra(eKey);
                        setOpenMenu(null);
                      }}
                    >
                      <span>{ERA_LABELS[eKey]}</span>
                      {placesEra === eKey && <Check size={14} />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="floating-pill zoom-pill">
              <button
                type="button"
                className="zoom-step-btn"
                aria-label="Zoom out map"
                onClick={onPlacesZoomOut}
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className="zoom-readout"
                onClick={onPlacesZoomReset}
              >
                {placesZoomPct}%
              </button>
              <button
                type="button"
                className="zoom-step-btn"
                aria-label="Zoom in map"
                onClick={onPlacesZoomIn}
              >
                <Plus size={14} />
              </button>
            </div>

            <button
              id="places-fit-btn"
              type="button"
              className="floating-pill circle-pill-btn"
              aria-label="Fit map to screen"
              onClick={onPlacesZoomReset}
            >
              <Maximize2 size={15} />
            </button>
          </>
        )}

        {activeTab === 'summary' && (
          <div className="dropdown-anchor">
            <button
              id="summary-download-btn"
              type="button"
              className="floating-pill control-pill-btn"
              onClick={() => setOpenMenu(openMenu === 'download' ? null : 'download')}
            >
              <Download size={15} color="#5C5852" />
              <span>Download</span>
              <ChevronDown size={14} color="#68645E" />
            </button>
            {openMenu === 'download' && (
              <div className="popover-menu up-right" style={{ minWidth: 245 }}>
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onExportGedcom();
                  }}
                >
                  <span>GEDCOM 5.5.1 (.ged)</span>
                  <Download size={14} color="#68645E" />
                </button>
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onExportMarkdown();
                  }}
                >
                  <span>Chronicle Markdown (.md)</span>
                  <FileText size={14} color="#68645E" />
                </button>
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onExportJson();
                  }}
                >
                  <span>Archive JSON Dataset (.json)</span>
                  <FileJson size={14} color="#68645E" />
                </button>
                <div className="popover-divider" />
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onPrintChronicle();
                  }}
                >
                  <span>Print / Save as PDF</span>
                  <Printer size={14} color="#68645E" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
