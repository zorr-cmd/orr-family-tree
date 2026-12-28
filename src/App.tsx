import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveTab,
  ArtifactsSubMode,
  ArtifactType,
  CustomUserState,
  EraFilter,
  LifeEvent,
  Person,
  PersonOverride,
  TimelineSubMode,
  TreeDataset,
  TreeLayoutMode,
} from './types';
import {
  FALLBACK_SEED_DATASET,
  loadCustomState,
  mergeDatasetWithCustomState,
  saveCustomState,
} from './utils/genealogy';
import {
  generateChronicleMarkdown,
  generateGedcom,
  triggerDownload,
} from './utils/exporters';
import { TopAndBottomChrome } from './components/TopAndBottomChrome';
import { TreeView } from './components/TreeView';
import { PersonDrawer } from './components/PersonDrawer';
import { ArtifactsView } from './components/ArtifactsView';
import { ForensicLightbox } from './components/ForensicLightbox';
import { TimelineView } from './components/TimelineView';
import { PlacesView } from './components/PlacesView';
import { SummaryView } from './components/SummaryView';
import { SearchModal, SearchSelection } from './components/SearchModal';
import { AddRecordModal } from './components/AddRecordModal';

export const App: React.FC = () => {
  const [rawDataset, setRawDataset] = useState<TreeDataset>(FALLBACK_SEED_DATASET);
  const [customState, setCustomState] = useState<CustomUserState>(() =>
    loadCustomState()
  );
  const lastVersionRef = useRef<string>('');

  // Primary navigation & contextual sub-modes
  const [activeTab, setActiveTab] = useState<ActiveTab>('tree');
  const [treeLayout, setTreeLayout] = useState<TreeLayoutMode>('fan-compact');
  const [maxGenerationsCap, setMaxGenerationsCap] = useState<number | 'all'>('all');
  const [treeZoomPct, setTreeZoomPct] = useState<number>(60);
  const [treeZoomSignal, setTreeZoomSignal] = useState<{
    action: 'in' | 'out' | 'reset';
    nonce: number;
  } | null>(null);

  const [artifactsSubMode, setArtifactsSubMode] =
    useState<ArtifactsSubMode>('gallery');
  const [artifactTypeFilter, setArtifactTypeFilter] = useState<
    ArtifactType | 'all'
  >('all');
  const [galleryZoomPct, setGalleryZoomPct] = useState<number>(100);

  const [timelineSubMode, setTimelineSubMode] =
    useState<TimelineSubMode>('stories');

  const [placesEra, setPlacesEra] = useState<EraFilter>('all');
  const [placesZoomPct, setPlacesZoomPct] = useState<number>(50);
  const [placesZoomSignal, setPlacesZoomSignal] = useState<{
    action: 'in' | 'out' | 'reset';
    nonce: number;
  } | null>(null);

  // Active drawers, lightbox, & modals
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    artifactId: string;
    cropBbox?: [number, number, number, number];
  } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [addModalState, setAddModalState] = useState<{
    open: boolean;
    personIdForEvent?: string | null;
  }>({ open: false });

  const [focusPersonReq, setFocusPersonReq] = useState<{
    personId: string;
    nonce: number;
  } | null>(null);
  const [highlightedPathIds, setHighlightedPathIds] = useState<string[] | null>(
    null
  );
  const [summaryScrollReq, setSummaryScrollReq] = useState<{
    id: string;
    nonce: number;
  } | null>(null);

  const lastHeaderSigRef = useRef<string>('');

  const isStaticSite = import.meta.env.VITE_STATIC_SITE === 'true';
  const baseUrl = import.meta.env.BASE_URL || '/';

  // Live fetch & background auto-reload when new research waves compile into /data/tree.json
  // Uses a lightweight HEAD signature check on background polls to avoid re-downloading 4+ MB unchanged JSON.
  const fetchTreeData = useCallback(async (force = false) => {
    try {
      const url = isStaticSite
        ? `${baseUrl}data/tree.json`
        : `${baseUrl}data/tree.json?t=${Date.now()}`;
      if (!force) {
        const headRes = await fetch(url, { method: 'HEAD', cache: 'no-store' });
        const sig = headRes.ok
          ? `${headRes.headers.get('etag') || ''}|${
              headRes.headers.get('last-modified') || ''
            }|${headRes.headers.get('content-length') || ''}`
          : '';
        // Drain the empty HEAD body so Chromium finishes cleanly without net::ERR_ABORTED.
        await headRes.text().catch(() => '');
        if (headRes.ok) {
          if (sig !== '||' && sig === lastHeaderSigRef.current) {
            return;
          }
          lastHeaderSigRef.current = sig;
        }
      }
      const res = await fetch(url, { cache: isStaticSite ? 'no-cache' : 'no-store' });
      if (!res.ok) return;
      const sig = `${res.headers.get('etag') || ''}|${
        res.headers.get('last-modified') || ''
      }|${res.headers.get('content-length') || ''}`;
      if (sig !== '||') {
        lastHeaderSigRef.current = sig;
      }
      const json: TreeDataset = await res.json();
      if (!json || !Array.isArray(json.people) || json.people.length === 0) {
        return;
      }
      const ver = `${json.meta?.generatedAt || ''}-${json.people.length}-${
        json.artifacts?.length || 0
      }-${json.chapters?.length || 0}-${json.sources?.length || 0}`;
      if (force || ver !== lastVersionRef.current) {
        lastVersionRef.current = ver;
        setRawDataset(json);
      }
    } catch {
      // keep existing or fallback seed dataset
    }
  }, [baseUrl, isStaticSite]);

  useEffect(() => {
    fetchTreeData(true);
    if (isStaticSite) return;
    const interval = window.setInterval(() => {
      fetchTreeData(false);
    }, 10000);
    return () => window.clearInterval(interval);
  }, [fetchTreeData, isStaticSite]);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette + Escape to dismiss open drawers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (
        e.key === 'Escape' &&
        !lightboxState &&
        !searchOpen &&
        !addModalState.open
      ) {
        if (selectedPersonId) {
          setSelectedPersonId(null);
          setHighlightedPathIds(null);
        } else if (selectedPlaceId) {
          setSelectedPlaceId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxState, searchOpen, addModalState.open, selectedPersonId, selectedPlaceId]);

  const dataset = useMemo(
    () => mergeDatasetWithCustomState(rawDataset, customState),
    [rawDataset, customState]
  );

  const peopleById = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of dataset.people) m.set(p.id, p);
    return m;
  }, [dataset.people]);

  const selectedPerson = selectedPersonId
    ? peopleById.get(selectedPersonId) || null
    : null;

  // Compute highlighted Ahnentafel slot numbers along active lineage path
  const { highlightedPathAhnens, highlightedPersonIdsSet } = useMemo(() => {
    if (!highlightedPathIds || highlightedPathIds.length < 2) {
      return { highlightedPathAhnens: null, highlightedPersonIdsSet: null };
    }
    const pSet = new Set(highlightedPathIds);
    const aSet = new Set<number>();
    // Walk backward from Zachary (index length-1, ahnen 1) up the exact chain
    let currAhnen = 1;
    aSet.add(1);
    for (let i = highlightedPathIds.length - 2; i >= 0; i--) {
      const child = peopleById.get(highlightedPathIds[i + 1]);
      const parentId = highlightedPathIds[i];
      if (!child) break;
      if (child.fatherId === parentId) {
        currAhnen = currAhnen * 2;
        aSet.add(currAhnen);
      } else if (child.motherId === parentId) {
        currAhnen = currAhnen * 2 + 1;
        aSet.add(currAhnen);
      }
    }
    return { highlightedPathAhnens: aSet, highlightedPersonIdsSet: pSet };
  }, [highlightedPathIds, peopleById]);

  const updateCustomState = (updater: (prev: CustomUserState) => CustomUserState) => {
    setCustomState((prev) => {
      const next = updater(prev);
      saveCustomState(next);
      return next;
    });
  };

  const handleSavePersonOverride = (pid: string, override: PersonOverride) => {
    updateCustomState((prev) => ({
      ...prev,
      personOverrides: {
        ...prev.personOverrides,
        [pid]: {
          ...(prev.personOverrides[pid] || {}),
          ...override,
        },
      },
    }));
  };

  const handleAddPerson = (
    newPerson: Person,
    linkInfo?: {
      anchorId: string;
      relation: 'father' | 'mother' | 'spouse' | 'child';
    }
  ) => {
    updateCustomState((prev) => {
      const nextOverrides = { ...prev.personOverrides };
      if (linkInfo) {
        const anchor = peopleById.get(linkInfo.anchorId);
        if (anchor) {
          if (linkInfo.relation === 'father') {
            (nextOverrides as any)[anchor.id] = {
              ...(nextOverrides[anchor.id] || {}),
              fatherId: newPerson.id,
            };
          } else if (linkInfo.relation === 'mother') {
            (nextOverrides as any)[anchor.id] = {
              ...(nextOverrides[anchor.id] || {}),
              motherId: newPerson.id,
            };
          }
        }
      }
      return {
        ...prev,
        addedPeople: [...prev.addedPeople, newPerson],
        personOverrides: nextOverrides,
      };
    });
    setSelectedPersonId(newPerson.id);
  };

  const handleAddEvent = (ev: LifeEvent) => {
    updateCustomState((prev) => ({
      ...prev,
      addedEvents: [...prev.addedEvents, ev],
    }));
  };

  const handleRemoveCustomPerson = (pid: string) => {
    updateCustomState((prev) => ({
      ...prev,
      addedPeople: prev.addedPeople.filter((p) => p.id !== pid),
    }));
    if (selectedPersonId === pid) setSelectedPersonId(null);
  };

  const handleShowInTree = (personId: string) => {
    setActiveTab('tree');
    setSelectedPlaceId(null);
    setSelectedPersonId(personId);
    setTimeout(() => {
      setFocusPersonReq({ personId, nonce: Date.now() });
    }, 40);
  };

  const handleNavigateToPlace = (placeId: string) => {
    setSelectedPersonId(null);
    setActiveTab('places');
    setSelectedPlaceId(placeId);
  };

  const handleSearchSelect = (sel: SearchSelection) => {
    setSearchOpen(false);
    if (sel.kind === 'person' || sel.kind === 'event') {
      setSelectedPlaceId(null);
      setSelectedPersonId(sel.id);
      if (activeTab === 'tree') {
        setFocusPersonReq({ personId: sel.id, nonce: Date.now() });
      }
    } else if (sel.kind === 'artifact') {
      setLightboxState({ artifactId: sel.id });
    } else if (sel.kind === 'place') {
      handleNavigateToPlace(sel.id);
    } else if (sel.kind === 'chapter') {
      setSelectedPersonId(null);
      setSelectedPlaceId(null);
      setActiveTab('summary');
      setTimeout(() => {
        setSummaryScrollReq({ id: sel.id, nonce: Date.now() });
      }, 60);
    }
  };

  const handleExportGedcom = () => {
    const ged = generateGedcom(dataset);
    triggerDownload('orr-nguyen-family-tree.ged', ged, 'text/plain;charset=utf-8');
  };

  const handleExportMarkdown = () => {
    const md = generateChronicleMarkdown(dataset);
    triggerDownload(
      'orr-nguyen-family-chronicle.md',
      md,
      'text/markdown;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    triggerDownload(
      'orr-nguyen-family-archive.json',
      JSON.stringify(dataset, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handlePrintChronicle = () => {
    if (activeTab !== 'summary') {
      setActiveTab('summary');
      setTimeout(() => window.print(), 250);
    } else {
      window.print();
    }
  };

  return (
    <div className={`app-shell mode-${activeTab}`}>
      {/* Persistent Floating Frosted Pill Chrome */}
      <TopAndBottomChrome
        dataset={dataset}
        activeTab={activeTab}
        isRightDrawerOpen={Boolean(selectedPerson || selectedPlaceId)}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setSelectedPersonId(null);
          setHighlightedPathIds(null);
          if (tab !== 'places') setSelectedPlaceId(null);
        }}
        maxGenerationsCap={maxGenerationsCap}
        onChangeMaxGenerationsCap={setMaxGenerationsCap}
        treeLayout={treeLayout}
        onChangeTreeLayout={setTreeLayout}
        treeZoomPct={treeZoomPct}
        onTreeZoomIn={() =>
          setTreeZoomSignal({ action: 'in', nonce: Date.now() })
        }
        onTreeZoomOut={() =>
          setTreeZoomSignal({ action: 'out', nonce: Date.now() })
        }
        onTreeZoomReset={() =>
          setTreeZoomSignal({ action: 'reset', nonce: Date.now() })
        }
        artifactsSubMode={artifactsSubMode}
        onChangeArtifactsSubMode={setArtifactsSubMode}
        artifactTypeFilter={artifactTypeFilter}
        onChangeArtifactTypeFilter={setArtifactTypeFilter}
        galleryZoomPct={galleryZoomPct}
        onGalleryZoomIn={() =>
          setGalleryZoomPct((z) => Math.min(175, z + 25))
        }
        onGalleryZoomOut={() =>
          setGalleryZoomPct((z) => Math.max(50, z - 25))
        }
        onGalleryZoomReset={() => setGalleryZoomPct(100)}
        timelineSubMode={timelineSubMode}
        onChangeTimelineSubMode={setTimelineSubMode}
        placesEra={placesEra}
        onChangePlacesEra={setPlacesEra}
        placesZoomPct={placesZoomPct}
        onPlacesZoomIn={() =>
          setPlacesZoomSignal({ action: 'in', nonce: Date.now() })
        }
        onPlacesZoomOut={() =>
          setPlacesZoomSignal({ action: 'out', nonce: Date.now() })
        }
        onPlacesZoomReset={() =>
          setPlacesZoomSignal({ action: 'reset', nonce: Date.now() })
        }
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAddModal={() => setAddModalState({ open: true })}
        onExportGedcom={handleExportGedcom}
        onExportMarkdown={handleExportMarkdown}
        onExportJson={handleExportJson}
        onPrintChronicle={handlePrintChronicle}
        onRefreshData={() => fetchTreeData(true)}
        onJumpToMethodology={() => {
          setSelectedPersonId(null);
          setSelectedPlaceId(null);
          setActiveTab('summary');
          setTimeout(() => {
            setSummaryScrollReq({ id: 'methodology', nonce: Date.now() });
          }, 60);
        }}
      />

      {/* Active Primary View */}
      <main style={{ width: '100%', height: '100%' }}>
        {activeTab === 'tree' && (
          <TreeView
            dataset={dataset}
            layoutMode={treeLayout}
            maxGenerationsCap={maxGenerationsCap}
            selectedPersonId={selectedPersonId}
            highlightedPathAhnens={highlightedPathAhnens}
            highlightedPersonIds={highlightedPersonIdsSet}
            focusRequest={focusPersonReq}
            zoomControlSignal={treeZoomSignal}
            onZoomPctChange={setTreeZoomPct}
            onSelectPerson={(pid) => setSelectedPersonId(pid)}
          />
        )}

        {activeTab === 'artifacts' && (
          <ArtifactsView
            dataset={dataset}
            subMode={artifactsSubMode}
            typeFilter={artifactTypeFilter}
            galleryZoomPct={galleryZoomPct}
            onOpenArtifact={(aid) => setLightboxState({ artifactId: aid })}
            onSelectPerson={(pid) => setSelectedPersonId(pid)}
          />
        )}

        {activeTab === 'timeline' && (
          <TimelineView
            dataset={dataset}
            subMode={timelineSubMode}
            onSelectPerson={(pid) => setSelectedPersonId(pid)}
            onOpenArtifact={(aid) => setLightboxState({ artifactId: aid })}
            onSelectPlace={handleNavigateToPlace}
          />
        )}

        {activeTab === 'places' && (
          <PlacesView
            dataset={dataset}
            eraFilter={placesEra}
            selectedPlaceId={selectedPlaceId}
            zoomControlSignal={placesZoomSignal}
            onZoomPctChange={setPlacesZoomPct}
            onSelectPlace={(plId) => {
              setSelectedPersonId(null);
              setSelectedPlaceId(plId);
            }}
            onSelectPerson={(pid) => {
              setSelectedPlaceId(null);
              setSelectedPersonId(pid);
            }}
            onOpenArtifact={(aid) => setLightboxState({ artifactId: aid })}
          />
        )}

        {activeTab === 'summary' && (
          <SummaryView
            dataset={dataset}
            scrollTargetId={summaryScrollReq}
            onSelectPerson={(pid) => setSelectedPersonId(pid)}
            onOpenArtifact={(aid, cropBbox) =>
              setLightboxState({ artifactId: aid, cropBbox })
            }
          />
        )}
      </main>

      {/* Right Frosted Person Drawer (accessible from any view!) */}
      {selectedPerson && (
        <PersonDrawer
          person={selectedPerson}
          dataset={dataset}
          onClose={() => {
            setSelectedPersonId(null);
            setHighlightedPathIds(null);
          }}
          onSelectPerson={(pid) => setSelectedPersonId(pid)}
          onShowInTree={handleShowInTree}
          onOpenArtifact={(aid) => setLightboxState({ artifactId: aid })}
          onSelectPlace={handleNavigateToPlace}
          onHighlightPath={setHighlightedPathIds}
          onSavePersonOverride={handleSavePersonOverride}
          onOpenAddEventForPerson={(pid) =>
            setAddModalState({ open: true, personIdForEvent: pid })
          }
        />
      )}

      {/* Dark Forensic Document Lightbox */}
      {lightboxState && (
        <ForensicLightbox
          artifactId={lightboxState.artifactId}
          initialCropBbox={lightboxState.cropBbox}
          dataset={dataset}
          onClose={() => setLightboxState(null)}
          onChangeArtifact={(aid) => setLightboxState({ artifactId: aid })}
          onSelectPerson={(pid) => setSelectedPersonId(pid)}
        />
      )}

      {/* Cmd+K Search Command Palette */}
      {searchOpen && (
        <SearchModal
          dataset={dataset}
          onClose={() => setSearchOpen(false)}
          onSelectResult={handleSearchSelect}
        />
      )}

      {/* + Add Family Record Modal */}
      {addModalState.open && (
        <AddRecordModal
          dataset={dataset}
          customState={customState}
          defaultPersonIdForEvent={addModalState.personIdForEvent}
          onClose={() => setAddModalState({ open: false })}
          onAddPerson={handleAddPerson}
          onAddEvent={handleAddEvent}
          onRemoveCustomPerson={handleRemoveCustomPerson}
        />
      )}
    </div>
  );
};

export default App;
