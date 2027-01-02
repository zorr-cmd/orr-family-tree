export type ConfidenceLevel = 'verified' | 'probable' | 'hypothesized' | 'gap';

export type FamilyBranch =
  | 'paternal-orr'
  | 'paternal-alice'
  | 'maternal-nguyen'
  | 'collateral';

export interface Person {
  id: string;
  givenName: string;
  middleName?: string;
  surname: string;
  marriedSurname?: string;
  nickname?: string;
  displayName: string;
  gender: 'M' | 'F' | 'U';
  generation: number;
  ahnenNumbers: number[];
  branch: FamilyBranch;
  quadrant: 0 | 1 | 2 | 3;
  living: boolean | null; // null when the person's vital status is unknown
  confidence: ConfidenceLevel;
  birthDate?: string;
  birthYear?: number;
  birthPlaceId?: string;
  birthPlaceLabel?: string;
  deathDate?: string;
  deathYear?: number;
  deathPlaceId?: string;
  deathPlaceLabel?: string;
  burialPlace?: string;
  fatherId?: string;
  motherId?: string;
  siblingIds?: string[]; // A family may identify siblings without specifying shared parents.
  spouseIds: string[];
  childrenIds: string[];
  avatarUrl?: string;
  summary: string;
  bio: string;
  occupation?: string;
  externalIds?: {
    wikitree?: string;
    familysearch?: string;
    findagrave?: string;
    wikipedia?: string;
  };
  sourceIds: string[];
  artifactIds: string[];
  notes?: string;
  isCustom?: boolean;
}

export type ArtifactType =
  | 'census'
  | 'vital'
  | 'newspaper'
  | 'obituary'
  | 'county-history'
  | 'directory'
  | 'military'
  | 'map'
  | 'photo'
  | 'parish'
  | 'archive-extract';

export interface ArtifactPinpoint {
  id: string;
  label: string;
  description: string;
  bbox: [number, number, number, number]; // normalized [x, y, w, h] in 0..1
  zoomLevel?: number;
  personId?: string;
}

export interface Artifact {
  id: string;
  number: number;
  title: string;
  type: ArtifactType;
  dateLabel: string;
  year?: number;
  placeId?: string;
  placeLabel?: string;
  imageUrl: string;
  thumbnailUrl?: string;
  width: number;
  height: number;
  citation: string;
  sourceUrl?: string;
  language: string;
  parsedTextEnglish: string;
  parsedTextOriginal?: string;
  personIds: string[];
  eventIds: string[];
  pinpoints: ArtifactPinpoint[];
  compareIds?: string[];
}

export type LifeEventType =
  | 'birth'
  | 'baptism'
  | 'marriage'
  | 'residence'
  | 'census'
  | 'migration'
  | 'military'
  | 'occupation'
  | 'education'
  | 'accident'
  | 'death'
  | 'burial'
  | 'milestone';

export interface LifeEvent {
  id: string;
  dateIsAccountYear?: boolean;
  personId: string;
  type: LifeEventType;
  title: string;
  dateLabel: string;
  year?: number;
  sortDate: string;
  placeId?: string;
  placeLabel?: string;
  description: string;
  relatedPersonIds?: string[];
  artifactIds?: string[];
  sourceIds: string[];
  isCustom?: boolean;
}

export interface Place {
  id: string;
  name: string;
  region: string;
  country: string;
  fullLabel: string;
  lat: number;
  lng: number;
  summary?: string;
}

export interface TimelineStory {
  id: string;
  familyAccount?: boolean;
  year: number;
  yearLabel: string;
  headline: string;
  deck: string;
  personIds: string[];
  placeId?: string;
  artifactId?: string;
  sourceIds: string[];
}

export interface ChapterFigure {
  artifactId: string;
  caption: string;
  cropBbox?: [number, number, number, number];
}

export interface ChapterParagraph {
  text: string;
  figure?: ChapterFigure;
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  subtitle?: string;
  eraLabel: string;
  paragraphs: ChapterParagraph[];
}

export interface Source {
  id: string;
  shortTitle: string;
  fullCitation: string;
  repository: string;
  url?: string;
  recordType: string;
  accessDate: string;
  verified: boolean;
}

export interface DatasetMeta {
  title?: string;
  rootPersonId?: string;
  generatedAt?: string;
  version?: string | number;
  maxGeneration?: number;
  totalPeople?: number;
  directAncestors?: number;
  supportedDirectAncestors?: number;
  unprovenDirectAncestors?: number;
  verifiedDirectAncestors?: number;
  probableDirectAncestors?: number;
  hypothesizedDirectAncestors?: number;
  verifiedPeople?: number;
  probablePeople?: number;
  totalArtifacts?: number;
  totalPlaces?: number;
  totalEvents?: number;
}

export interface ResearchLogEntry {
  shard?: string;
  lane?: string;
  date?: string;
  author?: string;
  topic?: string;
  status?: string;
  summary?: string;
}

export interface TreeDataset {
  meta?: DatasetMeta;
  stats?: DatasetMeta;
  people: Person[];
  artifacts: Artifact[];
  events: LifeEvent[];
  places: Place[];
  stories: TimelineStory[];
  chapters: Chapter[];
  sources: Source[];
  researchLog?: ResearchLogEntry[];
}

export interface PersonOverride {
  summary?: string;
  bio?: string;
  notes?: string;
  birthDate?: string;
  deathDate?: string;
  occupation?: string;
}

export interface CustomUserState {
  addedPeople: Person[];
  addedEvents: LifeEvent[];
  personOverrides: Record<string, PersonOverride>;
}

export type ActiveTab = 'tree' | 'artifacts' | 'timeline' | 'places' | 'summary';
export type TreeLayoutMode = 'fan' | 'fan-compact' | 'pedigree';
export type ArtifactsSubMode = 'gallery' | 'index';
export type TimelineSubMode = 'stories' | 'events';
export type EraFilter = 'all' | 'pre-1800' | '1800-1899' | '1900-1949' | '1950-2026';
