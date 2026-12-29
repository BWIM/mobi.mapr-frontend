import { Injectable, inject, signal, computed, effect, untracked } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { ProfileService } from './profile.service';
import { ProjectsService } from './project.service';
import { SettingsService } from './settings.service';
import { Map as MapLibreMap } from 'maplibre-gl';
import { MapService, ContentLayerFilters } from './map.service';
import { DashboardSessionService } from './dashboard-session.service';
import { ShareAccessService } from './share-access.service';
import { Profile, ProfileOption } from '../interfaces/profile';
import { MatDialog } from '@angular/material/dialog';
import type { FilterDialogData } from '../layout/left/filter-dialog/filter-dialog.component';
import { PersonaService } from './persona.service';
import { RegioStarService } from './regiostar.service';
import { StateService } from './state.service';
import { CategoryService } from './category.service';
import { Persona } from '../interfaces/persona';
import { RegioStar } from '../interfaces/regiostar';
import { Category } from '../interfaces/category';
import { State } from '../interfaces/features';
import { forkJoin, map } from 'rxjs';
import { ScoreColorsService } from './score-colors.service';
import { MOBILE_MEDIA_QUERY } from '../utils/breakpoints';

export type QualityBracket = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type TimeBracket = string;
export type AdminLevel = 'state' | 'county' | 'municipality' | 'hexagon';
export type LayerMode = 'auto' | 'manual';
export type StatsLevel = 'state' | 'county' | 'municipality';

/** Filter-related view state that can be restored from a shared URL. */
export interface ExternalFilterState {
  bewertung?: 'qualitaet' | 'zeit';
  profileIds?: number[];
  qualityBrackets?: QualityBracket[];
  timeBrackets?: TimeBracket[];
  regiostarIds?: number[];
  stateIds?: number[];
  /** Forced layer; `null` switches back to automatic. */
  layer?: AdminLevel | null;
}

const ALL_QUALITY_BRACKETS: QualityBracket[] = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * True when `selected` holds exactly the items of `all` (in any order). With `emptyMeansAll`, an
 * empty selection also counts as everything (as for states and RegioStars).
 */
function isFullSelection<T>(selected: readonly T[], all: readonly T[], emptyMeansAll = false): boolean {
  if (selected.length === 0) {
    return emptyMeansAll || all.length === 0;
  }
  const set = new Set(selected);
  return set.size === all.length && all.every(item => set.has(item));
}
const ADMIN_LEVELS: AdminLevel[] = ['state', 'county', 'municipality', 'hexagon'];
const ADMIN_LEVEL_RANK: Record<AdminLevel, number> = {
  state: 0,
  county: 1,
  municipality: 2,
  hexagon: 3,
};
// Give the freshly created map a moment to actually render before adding content layers.
const MAP_LOAD_GRACE_MS = 500;

/**
 * What the map should show, derived from the view mode and the filters.
 * `waiting`: compare/difference is on but a side has no filters yet.
 */
export type MapIntent =
  | { kind: 'none' }
  | { kind: 'waiting' }
  | { kind: 'single'; left: ContentLayerFilters }
  | { kind: 'compare' | 'difference'; left: ContentLayerFilters; right: ContentLayerFilters };

/** What was last applied, and to which map instances (a recreated map needs a full load). */
interface AppliedMapState {
  kind: 'single' | 'compare' | 'difference';
  maps: Array<MapLibreMap | null>;
  /** Null after a project switch: forces a full reload on the same maps. */
  left: ContentLayerFilters | null;
  right: ContentLayerFilters | null;
}

/** Arrays compare as sets (order is irrelevant for ids and brackets), everything else by value. */
function sameFilterValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return false;
    }
    const sortedA = a.map(String).sort();
    const sortedB = b.map(String).sort();
    return sortedA.every((value, index) => value === sortedB[index]);
  }
  return a === b;
}

/** Structural equality of two filter sets (replaces JSON.stringify comparisons). */
export function sameContentLayerFilters(
  a: ContentLayerFilters | null | undefined,
  b: ContentLayerFilters | null | undefined
): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof ContentLayerFilters>;
  for (const key of keys) {
    if (!sameFilterValue(a[key], b[key])) {
      return false;
    }
  }
  return true;
}

export function sameMapIntent(a: MapIntent, b: MapIntent): boolean {
  if (a.kind !== b.kind) {
    return false;
  }
  if (a.kind === 'none' || a.kind === 'waiting') {
    return true;
  }
  if (a.kind === 'single') {
    return sameContentLayerFilters(a.left, (b as typeof a).left);
  }
  const other = b as typeof a;
  return sameContentLayerFilters(a.left, other.left) && sameContentLayerFilters(a.right, other.right);
}

function sameMapInstances(a: Array<MapLibreMap | null>, b: Array<MapLibreMap | null>): boolean {
  return a.length === b.length && a.every((map, index) => map === b[index]);
}

@Injectable({
  providedIn: 'root'
})
export class FilterConfigService {
  private profileService = inject(ProfileService);
  private projectService = inject(ProjectsService);
  private settingsService = inject(SettingsService);
  private mapService = inject(MapService);
  private dashboardSessionService = inject(DashboardSessionService);
  private shareAccess = inject(ShareAccessService);
  private dialog = inject(MatDialog);
  private personaService = inject(PersonaService);
  private regiostarService = inject(RegioStarService);
  private stateService = inject(StateService);
  private categoryService = inject(CategoryService);
  private scoreColorsService = inject(ScoreColorsService);

  private readonly isMobile = toSignal(
    inject(BreakpointObserver).observe(MOBILE_MEDIA_QUERY).pipe(map((result) => result.matches)),
    { initialValue: false }
  );

  // Internal state signals
  private _selectedModes = signal<number[]>([]);
  private _selectedBewertung = signal<'qualitaet' | 'zeit'>('qualitaet');
  private _selectedPersonas = signal<number | null>(null);
  private _selectedRegioStars = signal<number[]>([]);
  private _selectedStates = signal<number[]>([]);
  private _selectedAdminLevel = signal<'state' | 'county' | 'municipality' | 'hexagon' | null>(null);
  private _layerMode = signal<LayerMode>('auto');
  private _currentMapZoom = signal<number>(7);
  private _layerFallbackNoticeNonce = signal<number>(0);
  private _selectedQualityBrackets = signal<QualityBracket[]>([...ALL_QUALITY_BRACKETS]);
  private _selectedTimeBrackets = signal<TimeBracket[]>([]);
  private _isMapCompareMode = signal<boolean>(false);
  private _isDifferenceView = signal<boolean>(false);
  private _pendingMapCompareEnable = signal<boolean>(false);
  private _rightSelectedModes = signal<number[]>([]);
  private _mapLayerRefreshNonce = signal<number>(0);
  private _mapModeTransitionInProgress = signal<boolean>(false);
  /** Set while a compare view requested by the URL is still waiting to be enabled. */
  private _urlCompareIntent = signal<boolean>(false);
  private _statsLevel = signal<StatsLevel>('county');
  private _compareMapsReady = signal<boolean>(false);

  private _allProfiles = signal<Profile[]>([]);
  private _modeOptions = signal<ProfileOption[]>([]);
  private profilesLoading = false;
  private profilesLoadAttempts = 0;
  private readonly maxProfilesLoadAttempts = 3;

  // Filter data
  private _allCategories = signal<Category[]>([]);
  private _allPersonas = signal<Persona[]>([]);
  private _allRegioStars = signal<RegioStar[]>([]);
  private _allStates = signal<State[]>([]);
  
  // Track when filter data is loaded (for initialization order)
  private _isFilterDataLoaded = signal<boolean>(false);
  /** Project id that the loaded filter data belongs to (guards stale async completions). */
  private _filterDataProjectId = signal<number | null>(null);
  /** Bumped on every project switch to invalidate in-flight map work. */
  private projectLoadGeneration = 0;
  
  // Track which projects have had filters initialized (to only preselect on first load)
  private _initializedProjectIds = new Set<number>();
  
  // Track if settings have been loaded from localStorage (to distinguish first load from reload)
  private _settingsLoaded = false;

  // Public readonly signals
  readonly selectedModes = this._selectedModes.asReadonly();
  readonly selectedBewertung = this._selectedBewertung.asReadonly();
  readonly selectedPersonas = this._selectedPersonas.asReadonly();
  readonly selectedRegioStars = this._selectedRegioStars.asReadonly();
  readonly selectedStates = this._selectedStates.asReadonly();
  readonly selectedAdminLevel = this._selectedAdminLevel.asReadonly();
  readonly layerMode = this._layerMode.asReadonly();
  readonly currentMapZoom = this._currentMapZoom.asReadonly();
  readonly layerFallbackNoticeNonce = this._layerFallbackNoticeNonce.asReadonly();
  readonly selectedQualityBrackets = this._selectedQualityBrackets.asReadonly();
  readonly selectedTimeBrackets = this._selectedTimeBrackets.asReadonly();
  readonly modeOptions = this._modeOptions.asReadonly();
  readonly allProfiles = this._allProfiles.asReadonly();
  readonly allCategories = this._allCategories.asReadonly();
  readonly statsLevel = this._statsLevel.asReadonly();
  /**
   * Brackets shown on the map. The mobile legend cannot hide any, so there the map always shows all
   * of them, also when a link or an earlier desktop visit hid some.
   */
  readonly shownQualityBrackets = computed(() =>
    this.isMobile() ? ALL_QUALITY_BRACKETS : this._selectedQualityBrackets()
  );
  readonly shownTimeBrackets = computed(() =>
    this.isMobile() ? this.scoreColorsService.bracketIds() : this._selectedTimeBrackets()
  );
  /** True once profiles and filter catalogs are loaded for the current project. */
  readonly isProjectFilterStateReady = computed(() => {
    const project = this.projectService.project();
    return (
      !!project &&
      this._isFilterDataLoaded() &&
      this._filterDataProjectId() === project.id &&
      this._modeOptions().length > 0 &&
      this._selectedModes().length > 0
    );
  });
  /**
   * True when any project-scoped selection differs from what a freshly opened project shows
   * (the defaults resetProjectSelections() restores). Rating mode and stats level don't count.
   */
  readonly hasProjectSelectionChanges = computed(() => {
    if (!this.isProjectFilterStateReady()) {
      return false;
    }
    if (this._isMapCompareMode() || this._pendingMapCompareEnable() || this._layerMode() === 'manual') {
      return true;
    }
    const projectModes = [...this.getProfileIdsInProject()];
    return (
      !isFullSelection(this._selectedModes(), projectModes) ||
      !isFullSelection(this.shownQualityBrackets(), ALL_QUALITY_BRACKETS) ||
      !isFullSelection(this.shownTimeBrackets(), this.scoreColorsService.bracketIds()) ||
      !isFullSelection(this._selectedRegioStars(), this._allRegioStars().map(r => r.id), true) ||
      !isFullSelection(this._selectedStates(), this._allStates().map(s => s.id), true)
    );
  });
  /** Categories are used as activities; selection is always "all". */
  readonly allActivities = computed(() =>
    this._allCategories().map(category => ({
      id: category.id,
      name: category.name,
      display_name: category.display_name,
      description: category.description
    }))
  );
  readonly selectedActivities = computed(() => this._allCategories().map(category => category.id));
  readonly allPersonas = this._allPersonas.asReadonly();
  readonly allRegioStars = this._allRegioStars.asReadonly();
  readonly allStates = this._allStates.asReadonly();
  readonly isMapCompareMode = this._isMapCompareMode.asReadonly();
  readonly isDifferenceView = this._isDifferenceView.asReadonly();
  readonly pendingMapCompareEnable = this._pendingMapCompareEnable.asReadonly();
  /** Side-by-side compare view; share viewers only when their share enables `compare`. */
  readonly canUseMapCompare = this.shareAccess.canCompare;
  /** Difference map; share viewers only when their share enables `compare` and `difference`. */
  readonly canUseDifferenceView = this.shareAccess.canUseDifference;
  /**
   * State / RegioStar filters (dialog, reset, URL params). Share viewers only when their share
   * enables `filters`; the backend already limits the options to the share's restriction.
   */
  readonly canEditAdvancedFilters = this.shareAccess.canEditAdvancedFilters;
  readonly hasUrlCompareIntent = this._urlCompareIntent.asReadonly();
  readonly compareMapsReady = this._compareMapsReady.asReadonly();
  readonly canConfirmMapCompare = computed(() => {
    if (!this._pendingMapCompareEnable()) {
      return false;
    }
    if (!this.canUseMapCompare()) {
      return false;
    }
    if (!this.projectService.project()) {
      return false;
    }
    if (this._allProfiles().length === 0) {
      return false;
    }
    if (!this._isFilterDataLoaded()) {
      return false;
    }
    if (!this.contentLayerFilters() || !this.rightContentLayerFilters()) {
      return false;
    }
    if (this._selectedModes().length === 0 || this._rightSelectedModes().length === 0) {
      return false;
    }
    return true;
  });
  readonly rightSelectedModes = this._rightSelectedModes.asReadonly();
  readonly isMapModeTransitionInProgress = this._mapModeTransitionInProgress.asReadonly();
  readonly isModeSelectionLocked = computed(
    () => this._mapModeTransitionInProgress() || this.mapService.isMapLoading()
  );

  // Computed signal to check if project is MID (replaces is_mid check)
  // A project is MID if category length != 1 (i.e., 0 or 2+ categories)
  readonly hasCategories = computed(() => this._allCategories().length !== 1);
  readonly isShareKeyOnly = computed(() => this.dashboardSessionService.accessMethod() === 'share_key');
  readonly isRegiostarFilterMode = computed(() => {
    const all = this._allRegioStars();
    const selected = this._selectedRegioStars();
    return all.length > 0 && selected.length > 0 && selected.length < all.length;
  });
  readonly availableAdminLevels = computed<AdminLevel[]>(() => {
    if (!this.isShareKeyOnly()) {
      return [...ADMIN_LEVELS];
    }

    return this.getShareKeySelectableAdminLevels(this.getZoomForAdminLevel());
  });
  readonly effectiveAdminLevel = computed<AdminLevel>(() => {
    if (this._layerMode() === 'manual' && this._selectedAdminLevel()) {
      return this._selectedAdminLevel()!;
    }
    return this.determineDefaultAdminLevel(this.getZoomForAdminLevel(), this.isRegiostarFilterMode());
  });

  readonly groupedRegioStars = computed(() => {
    const regiostars = this._allRegioStars();
    const grouped = new Map<string, RegioStar[]>();
    
    regiostars.forEach(regiostar => {
      const key = (regiostar.class_name?.display_name) || 'Other';
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(regiostar);
    });
    
    return Array.from(grouped.entries()).map(([class_name, items]) => ({
      class_name,
      regiostars: items.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    })).sort((a, b) => {
      const aName = a.class_name || '';
      const bName = b.class_name || '';
      return aName.localeCompare(bName);
    });
  });

  /** Sorted selected profile IDs within project base_profiles (API profile_ids). */
  readonly currentProfileIds = computed((): number[] | null => {
    return this.getSelectedBaseProfileIds(this._selectedModes());
  });

  readonly rightCurrentProfileIds = computed((): number[] | null => {
    return this.getSelectedBaseProfileIds(this._rightSelectedModes());
  });

  readonly contentLayerFilters = computed<ContentLayerFilters | null>(() => {
    const profileIds = this.currentProfileIds();
    return this.buildContentLayerFilters(profileIds);
  });

  readonly rightContentLayerFilters = computed<ContentLayerFilters | null>(() => {
    const profileIds = this.rightCurrentProfileIds();
    return this.buildContentLayerFilters(profileIds);
  });

  /** The single source for what the map shows; only structural changes propagate. */
  readonly mapIntent = computed<MapIntent>(() => {
    const left = this.contentLayerFilters();
    if (!this._isMapCompareMode()) {
      return left ? { kind: 'single', left } : { kind: 'none' };
    }
    const right = this.rightContentLayerFilters();
    if (!left || !right) {
      return { kind: 'waiting' };
    }
    return { kind: this._isDifferenceView() ? 'difference' : 'compare', left, right };
  }, { equal: sameMapIntent });

  private buildContentLayerFilters(profileIds: number[] | null): ContentLayerFilters | null {
    if (!profileIds || profileIds.length === 0) {
      return null;
    }

    const featureType: 'index' | 'score' = this._selectedBewertung() === 'zeit' ? 'score' : 'index';
    const selectedAdminLevel = this.effectiveAdminLevel();

    return {
      profile_ids: profileIds,
      feature_type: featureType,
      state_ids: this.resolveIdsForTileFilter(this._selectedStates(), () =>
        this._allStates().map(s => s.id)
      ),
      regiostar_ids: this.resolveIdsForTileFilter(this._selectedRegioStars(), () =>
        this._allRegioStars().map(r => r.id)
      ),
      admin_level: selectedAdminLevel,
      selected_quality_brackets: [...this.shownQualityBrackets()],
      selected_time_brackets: [...this.shownTimeBrackets()]
    };
  }

  /**
   * Empty or "all selected" both mean unfiltered tiles — omit the param so
   * preselect-all after catalog load does not force a second tile fetch.
   * allIds are read lazily so an empty selection does not depend on catalog load.
   */
  private resolveIdsForTileFilter(
    selected: number[],
    getAllIds: () => number[]
  ): number[] | undefined {
    if (selected.length === 0) {
      return undefined;
    }
    const allIds = getAllIds();
    if (allIds.length > 0 && selected.length === allIds.length) {
      const allSet = new Set(allIds);
      if (selected.every(id => allSet.has(id))) {
        return undefined;
      }
    }
    return selected;
  }

  private getSelectedBaseProfileIds(selectedIds: number[]): number[] | null {
    const project = this.projectService.project();

    if (!project || !project.base_profiles || selectedIds.length === 0) {
      return null;
    }

    const allowed = new Set(project.base_profiles);
    const selectedProfileIds = [...new Set(selectedIds.filter(id => allowed.has(id)))]
      .sort((a, b) => a - b);

    return selectedProfileIds.length > 0 ? selectedProfileIds : null;
  }

  // Fallback Material icon names when a profile has no icon_name
  private readonly modeIcons: { [key: string]: string } = {
    'pedestrian': 'directions_walk',
    'bicycle': 'directions_bike',
    'car': 'directions_car',
    'bus': 'directions_bus',
    'transit': 'train',
    'tram': 'tram',
    'default': 'directions'
  };

  // Applying the map intent: one run at a time; requests during a run trigger one re-run.
  private mapApplyRunning = false;
  private mapApplyRerun = false;
  /** Bumped to abandon an in-flight apply (maps recreated, project switched). */
  private mapApplyToken = 0;
  private lastApplied: AppliedMapState | null = null;
  /** Map instances currently in (or past) their grace period before the first load. */
  private graceMaps: Array<MapLibreMap | null> | null = null;
  private initialLoadTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Initialize data loading
    this.loadProfilesAndModes();

    // Track previous project ID to detect project changes
    let previousProjectId: number | null = null;

    // React to project changes to load all filter data and update mode selection
    effect(() => {
      const currentProject = this.projectService.project();
      const context = this.projectService.projectContext();
      if (currentProject) {
        if (previousProjectId !== currentProject.id) {
          this._rightSelectedModes.set([]);
          this._isMapCompareMode.set(false);
          this._isDifferenceView.set(false);
          this._pendingMapCompareEnable.set(false);
          this._compareMapsReady.set(false);

          // Only the first project of a session restores the user's stored selections, and only
          // when they were made in that project (validated once its data is loaded). Every
          // switch starts fresh: empty selections are preselected with "all" from the new
          // project's data. The project context (not `previousProjectId`) decides this, because
          // the project is briefly null while the next one loads.
          const isInitialProject = context?.reason === 'initial' && context.id === currentProject.id;
          if (!isInitialProject || !this.restoreStoredSelections(currentProject.id)) {
            this.clearSelectionsForNewProject();
          }

          // Reset filter-data gating so the map waits for the new project's filter options.
          this._isFilterDataLoaded.set(false);
          this._filterDataProjectId.set(null);
          this.projectLoadGeneration++;
          // Same maps, new project data: abandon in-flight work and reload fully.
          this.cancelMapApply(false);

          // Remove old project from initialized set (new project needs initialization)
          if (previousProjectId !== null) {
            this._initializedProjectIds.delete(previousProjectId);
          }
        }
        previousProjectId = currentProject.id;

        // Load all filter data when project is loaded
        this.loadAllFilterData(currentProject.id);
        
        // Update mode selection if profiles are already loaded
        // This will update mode options and validate selection (including URL params)
        if (this._allProfiles().length > 0) {
          this.updateModeSelection(currentProject.base_profiles);
        } else {
          // Profiles may have failed or not finished on cold start — retry so modes/circles can resolve.
          this.loadProfilesAndModes();
        }
      } else {
        // Reset when project is cleared
        previousProjectId = null;
        this.cancelMapApply(false);
        this._isFilterDataLoaded.set(false);
        this._filterDataProjectId.set(null);
        this.projectLoadGeneration++;
        this._compareMapsReady.set(false);
        // Clear initialized project IDs when project is cleared
        this._initializedProjectIds.clear();
      }
    });

    effect(() => {
      this.dashboardSessionService.accessMethod();
      this._currentMapZoom();
      this._layerMode();
      this._selectedRegioStars();
      this._allRegioStars();
      this.syncLayerForZoomInternal({ emitFallbackNotice: false, persist: false });
    });

    // Apply the map intent to MapService. Re-runs when the intent changes structurally, when a
    // map mode transition ends, when compare maps become ready, or on refreshMapLayers()
    // (maps recreated, zoom crossed a layer band).
    effect(() => {
      this.mapIntent();
      this._mapModeTransitionInProgress();
      this._compareMapsReady();
      this._mapLayerRefreshNonce();
      untracked(() => this.requestMapApply());
    });

    effect(() => {
      if (!this.canUseDifferenceView() && this._isDifferenceView() && this._isMapCompareMode()) {
        this._mapModeTransitionInProgress.set(true);
        this._compareMapsReady.set(false);
        this._isDifferenceView.set(false);
      }
    });

    effect(() => {
      if (!this.canUseMapCompare()) {
        this._pendingMapCompareEnable.set(false);
        if (this._isMapCompareMode()) {
          this._mapModeTransitionInProgress.set(true);
          this._isDifferenceView.set(false);
          this._isMapCompareMode.set(false);
        }
      }
    });

    // Load settings from localStorage
    this.loadSettings();
  }

  /**
   * Load profiles and modes from API
   */
  private loadProfilesAndModes(): void {
    if (this.profilesLoading || this._allProfiles().length > 0) {
      return;
    }
    if (this.profilesLoadAttempts >= this.maxProfilesLoadAttempts) {
      return;
    }

    this.profilesLoading = true;
    this.profilesLoadAttempts++;
    this.profileService.getProfiles(1, 1000).subscribe({
      next: (response) => {
        this.profilesLoading = false;
        this._allProfiles.set(response.results);
        this.updateModeSelectionFromProject();
        this.validateModeSelection();
      },
      error: (error) => {
        this.profilesLoading = false;
        console.error('Error loading profiles:', error);
        // Retry shortly if a project is already waiting on profile_ids (cold-start auth races).
        if (
          this.projectService.project() &&
          this._allProfiles().length === 0 &&
          this.profilesLoadAttempts < this.maxProfilesLoadAttempts
        ) {
          setTimeout(() => this.loadProfilesAndModes(), 500);
        }
      }
    });
  }

  /**
   * Load all filter data (RegioStars, States, Categories and Personas)
   * Always tries to load categories - if none are returned, the project doesn't support categories
   * For share_key-only users, skip loading and use defaults (empty arrays = undefined in API = all items)
   * @param projectId - The current project ID to track initialization
   */
  private loadAllFilterData(projectId?: number): void {
    const loadGeneration = this.projectLoadGeneration;
    const expectedProjectId = projectId;
    // Share viewers who may not change state / RegioStar filters always see everything.
    const lockedFilters = !this.shareAccess.canEditAdvancedFilters();

    // Always load RegioStars, States, Categories and Personas (including for share_key users so they can see the data)
    const regiostars$ = this.regiostarService.getRegioStars(1, 100);
    const states$ = this.stateService.getStates(1, 100);
    const categories$ = this.categoryService.getCategories(1, 100);
    const personas$ = this.personaService.getPersonas(1, 100);

    forkJoin({
      regiostars: regiostars$,
      states: states$,
      categories: categories$,
      personas: personas$
    }).subscribe({
      next: (responses) => {
        if (!this.isProjectLoadCurrent(loadGeneration, expectedProjectId)) {
          return;
        }

        this._allRegioStars.set(responses.regiostars.results);
        this._allStates.set(responses.states.results);
        this._allCategories.set(responses.categories.results);
        this._allPersonas.set(responses.personas.results);

        // Locked filters: always preselect all items (the viewer can't modify them anyway)
        if (lockedFilters) {
          this.validateSelectedPersona();
          this.preselectAllRegioStars();
          this.preselectAllStates();
          
          if (expectedProjectId !== undefined) {
            this._initializedProjectIds.add(expectedProjectId);
          }
          this.markFilterDataLoadedForProject(expectedProjectId);
          return;
        }

        // Check if this is first load (not initialized) and if settings were loaded from localStorage
        const isFirstLoad = projectId !== undefined && !this._initializedProjectIds.has(projectId);
        const hasLoadedSettings = this._settingsLoaded;
        
        if (isFirstLoad && !hasLoadedSettings) {
          // First load with no saved settings - preselect all items
          this.validateSelectedPersona();
          this.preselectAllRegioStars();
          this.preselectAllStates();
          
          // Mark this project as initialized
          this._initializedProjectIds.add(projectId);
        } else {
          // Either not first load or settings were loaded - validate existing selections
          this.validateFilterSelections();
          // Mark as initialized if not already
          if (projectId !== undefined) {
            this._initializedProjectIds.add(projectId);
          }
        }
        
        this.markFilterDataLoadedForProject(expectedProjectId);
      },
      error: (error) => {
        console.error('Error loading filter data:', error);
        if (!this.isProjectLoadCurrent(loadGeneration, expectedProjectId)) {
          return;
        }
        // Still mark as loaded to allow the flow to continue
        this.markFilterDataLoadedForProject(expectedProjectId);
      }
    });
  }

  private isProjectLoadCurrent(loadGeneration: number, expectedProjectId?: number): boolean {
    if (loadGeneration !== this.projectLoadGeneration) {
      return false;
    }

    if (expectedProjectId === undefined) {
      return true;
    }

    return this.projectService.project()?.id === expectedProjectId;
  }

  private markFilterDataLoadedForProject(projectId?: number): void {
    const currentProjectId = this.projectService.project()?.id;
    if (projectId !== undefined && currentProjectId !== projectId) {
      return;
    }

    this._filterDataProjectId.set(currentProjectId ?? null);
    this._isFilterDataLoaded.set(true);
  }

  /**
   * Keep a selected persona only if it exists in the loaded list.
   * Never invent a default — omitted persona uses the baked project mix.
   */
  private validateSelectedPersona(): void {
    const currentSelection = this._selectedPersonas();
    if (currentSelection === null) {
      return;
    }
    const personaExists = this._allPersonas().some(p => p.id === currentSelection);
    if (!personaExists) {
      this._selectedPersonas.set(null);
    }
  }

  /**
   * Preselect all regiostars
   */
  private preselectAllRegioStars(): void {
    const allRegioStarIds = this._allRegioStars().map(r => r.id);
    this._selectedRegioStars.set([...allRegioStarIds]);
  }

  /**
   * Preselect all states
   */
  private preselectAllStates(): void {
    const allStateIds = this._allStates().map(s => s.id);
    this._selectedStates.set([...allStateIds]);
  }

  /**
   * Validate existing filter selections against loaded data
   * Removes invalid selections but preserves valid ones
   * If selections are empty, preselects all available items
   */
  private validateFilterSelections(): void {
    this.syncIdSelection(
      this._selectedRegioStars(),
      new Set(this._allRegioStars().map(r => r.id)),
      ids => this._selectedRegioStars.set(ids)
    );
    this.syncIdSelection(
      this._selectedStates(),
      new Set(this._allStates().map(s => s.id)),
      ids => this._selectedStates.set(ids)
    );
    this.validateSelectedPersona();
  }

  /**
   * Update profile options based on project base_profiles
   */
  private updateModeSelectionFromProject(): void {
    const currentProject = this.projectService.project();
    if (currentProject && currentProject.base_profiles) {
      this.updateModeSelection(currentProject.base_profiles);
    }
  }

  /**
   * Update available profile options and validate selection
   */
  private updateModeSelection(baseProfiles: number[]): void {
    if (!baseProfiles || baseProfiles.length === 0 || this._allProfiles().length === 0) {
      this._modeOptions.set([]);
      return;
    }

    const profilesById = new Map(this._allProfiles().map(profile => [profile.id, profile]));
    const options: ProfileOption[] = [];

    baseProfiles.forEach(profileId => {
      const profile = profilesById.get(profileId);
      if (!profile) {
        return;
      }
      const modeName = profile.mode?.name ?? '';
      options.push({
        id: profile.id,
        name: profile.name,
        display_name: profile.display_name,
        icon: profile.icon_name
          || profile.mode?.icon_name
          || this.modeIcons[modeName.toLowerCase()]
          || this.modeIcons['default'],
        modeName
      });
    });

    this._modeOptions.set(options);

    this.validateModeSelection();
    this.validateRightModeSelection();
  }

  private getProfileIdsInProject(): Set<number> {
    const currentProject = this.projectService.project();
    const profileIds = new Set<number>();
    if (!currentProject?.base_profiles) {
      return profileIds;
    }

    const knownIds = new Set(this._allProfiles().map(p => p.id));
    currentProject.base_profiles.forEach(profileId => {
      if (knownIds.has(profileId)) {
        profileIds.add(profileId);
      }
    });
    return profileIds;
  }

  private syncIdSelection(
    currentIds: number[],
    allowedIds: Set<number>,
    setter: (ids: number[]) => void
  ): void {
    if (allowedIds.size === 0) {
      return;
    }

    if (currentIds.length === 0) {
      setter(Array.from(allowedIds));
      return;
    }

    const validIds = currentIds.filter(id => allowedIds.has(id));
    if (validIds.length === 0) {
      setter(Array.from(allowedIds));
    } else if (validIds.length !== currentIds.length) {
      setter(validIds);
    }
  }

  /**
   * Validate and update profile selection against available project profiles
   */
  private validateModeSelection(): void {
    this.syncIdSelection(this._selectedModes(), this.getProfileIdsInProject(), ids => this._selectedModes.set(ids));
  }

  private validateRightModeSelection(): void {
    this.syncIdSelection(this._rightSelectedModes(), this.getProfileIdsInProject(), ids => this._rightSelectedModes.set(ids));
  }

  /**
   * Toggle profile selection. At least one profile must remain selected.
   */
  toggleMode(modeId: number): void {
    const currentModes = this._selectedModes();
    const index = currentModes.indexOf(modeId);
    if (index > -1) {
      if (currentModes.length === 1) {
        return;
      }
      this._selectedModes.set(currentModes.filter(id => id !== modeId));
    } else {
      // Only profiles of the project (with a share key: of the share) can be selected.
      if (!this.getProfileIdsInProject().has(modeId)) {
        return;
      }
      this._selectedModes.set([...currentModes, modeId]);
    }
    this.saveSettings();
  }

  /**
   * True when this mode is selected and it is the only selected mode (cannot deselect).
   */
  isOnlySelectedMode(modeId: number): boolean {
    const modes = this._selectedModes();
    return modes.length === 1 && modes.includes(modeId);
  }

  /**
   * Check if mode is selected
   */
  isModeSelected(modeId: number): boolean {
    return this._selectedModes().includes(modeId);
  }

  requestEnableMapCompare(rightModeIds?: number[]): void {
    if (!this.canUseMapCompare() || this._isMapCompareMode() || this._pendingMapCompareEnable()) {
      return;
    }

    if (rightModeIds?.length) {
      this._rightSelectedModes.set(rightModeIds);
    } else {
      this._rightSelectedModes.set([...this._selectedModes()]);
    }
    this.validateRightModeSelection();
    this._pendingMapCompareEnable.set(true);
  }

  confirmEnableMapCompare(): void {
    if (!this._pendingMapCompareEnable()) {
      return;
    }
    this._pendingMapCompareEnable.set(false);
    this._isMapCompareMode.set(true);
    this._urlCompareIntent.set(false);
  }

  /**
   * Applies filter state coming from outside (e.g. a shared URL). Every value is validated against
   * the current project and the viewer's permissions; values that are not allowed are ignored.
   * Call only when `isProjectFilterStateReady()` is true.
   */
  applyExternalFilterState(state: ExternalFilterState): void {
    if (state.bewertung) {
      this._selectedBewertung.set(state.bewertung);
    }

    if (state.profileIds) {
      const allowed = this.getProfileIdsInProject();
      const valid = [...new Set(state.profileIds.filter(id => allowed.has(id)))];
      if (valid.length > 0 && !this.sameIds(valid, this._selectedModes())) {
        this._selectedModes.set(valid);
      }
    }

    if (state.qualityBrackets) {
      const valid = ALL_QUALITY_BRACKETS.filter(b => state.qualityBrackets!.includes(b));
      if (valid.length > 0 || state.qualityBrackets.length === 0) {
        this._selectedQualityBrackets.set(valid);
      }
    }

    if (state.timeBrackets) {
      const available = this.scoreColorsService.bracketIds();
      const valid = available.filter(b => state.timeBrackets!.includes(b));
      if (valid.length > 0 || state.timeBrackets.length === 0) {
        this._selectedTimeBrackets.set(valid);
      }
    }

    // Advanced filters only when the viewer may change them (share `filters` flag).
    if (this.canEditAdvancedFilters()) {
      if (state.regiostarIds) {
        const allowed = new Set(this._allRegioStars().map(r => r.id));
        const valid = state.regiostarIds.filter(id => allowed.has(id));
        if (valid.length > 0) {
          this._selectedRegioStars.set(valid);
        }
      }
      if (state.stateIds) {
        const allowed = new Set(this._allStates().map(s => s.id));
        const valid = state.stateIds.filter(id => allowed.has(id));
        if (valid.length > 0) {
          this._selectedStates.set(valid);
        }
      }
    }

    if (state.layer === null) {
      if (this._layerMode() === 'manual') {
        this.setLayerModeAuto();
      }
    } else if (state.layer && this.availableAdminLevels().includes(state.layer)) {
      this._layerMode.set('manual');
      this._selectedAdminLevel.set(state.layer);
      this.refreshMapLayers();
    }

    this.saveSettings();
  }

  /**
   * Turns on the compare view with the given right-hand profiles (or updates them when it is
   * already on). Returns false when the viewer is not allowed to use the compare view.
   */
  applyExternalCompareState(rightProfileIds: number[]): boolean {
    if (!this.canUseMapCompare()) {
      this._urlCompareIntent.set(false);
      return false;
    }
    const allowed = this.getProfileIdsInProject();
    const valid = [...new Set(rightProfileIds.filter(id => allowed.has(id)))];
    if (valid.length === 0) {
      this._urlCompareIntent.set(false);
      return false;
    }

    if (this._isMapCompareMode() || this._pendingMapCompareEnable()) {
      if (!this.sameIds(valid, this._rightSelectedModes())) {
        this._rightSelectedModes.set(valid);
      }
      return true;
    }

    this._urlCompareIntent.set(true);
    this.requestEnableMapCompare(valid);
    return true;
  }

  /**
   * Marks that a compare view is expected from the URL, so the map host does not build a single
   * map that would be torn down right after.
   */
  setUrlCompareIntent(intent: boolean): void {
    this._urlCompareIntent.set(intent);
  }

  setStatsLevel(level: StatsLevel): void {
    if (this._statsLevel() === level) {
      return;
    }
    this._statsLevel.set(level);
    this.settingsService.saveSettings({ statsLevel: level });
  }

  private sameIds(a: number[], b: number[]): boolean {
    if (a.length !== b.length) {
      return false;
    }
    const set = new Set(b);
    return a.every(id => set.has(id));
  }

  toggleMapCompare(): void {
    if (!this.canUseMapCompare()) {
      return;
    }

    if (this._isMapCompareMode()) {
      this.exitMapCompare();
      return;
    }

    this.requestEnableMapCompare();
  }

  /** Back to the single map (also cancels a requested compare view). */
  private exitMapCompare(): void {
    this._pendingMapCompareEnable.set(false);
    this._urlCompareIntent.set(false);
    if (!this._isMapCompareMode()) {
      return;
    }
    this._mapModeTransitionInProgress.set(true);
    this._isDifferenceView.set(false);
    this._isMapCompareMode.set(false);
  }

  toggleDifferenceView(): void {
    if (!this._isMapCompareMode()) {
      return;
    }
    if (!this._isDifferenceView() && !this.canUseDifferenceView()) {
      return;
    }
    this._mapModeTransitionInProgress.set(true);
    this._compareMapsReady.set(false);
    this._isDifferenceView.update((value) => !value);
  }

  setMapModeTransitionInProgress(inProgress: boolean): void {
    this._mapModeTransitionInProgress.set(inProgress);
  }

  setCompareMapsReady(ready: boolean): void {
    this._compareMapsReady.set(ready);
    if (ready) {
      this.refreshMapLayers();
    }
  }

  /** The map host is about to replace its maps: drop in-flight work and what was applied. */
  resetMapLayerUpdateState(): void {
    this.cancelMapApply(true);
  }

  private clearInitialLoadTimer(): void {
    if (this.initialLoadTimer !== null) {
      clearTimeout(this.initialLoadTimer);
      this.initialLoadTimer = null;
    }
  }

  private scheduleInitialLoad(callback: () => void): void {
    this.clearInitialLoadTimer();
    this.initialLoadTimer = setTimeout(() => {
      this.initialLoadTimer = null;
      callback();
    }, MAP_LOAD_GRACE_MS);
  }

  refreshMapLayers(): void {
    this._mapLayerRefreshNonce.update(value => value + 1);
  }

  toggleRightMode(modeId: number): void {
    const currentModes = this._rightSelectedModes();
    const index = currentModes.indexOf(modeId);
    if (index > -1) {
      if (currentModes.length === 1) {
        return;
      }
      this._rightSelectedModes.set(currentModes.filter(id => id !== modeId));
    } else {
      // Only profiles of the project (with a share key: of the share) can be selected.
      if (!this.getProfileIdsInProject().has(modeId)) {
        return;
      }
      this._rightSelectedModes.set([...currentModes, modeId]);
    }
  }

  isRightOnlySelectedMode(modeId: number): boolean {
    const modes = this._rightSelectedModes();
    return modes.length === 1 && modes.includes(modeId);
  }

  isRightModeSelected(modeId: number): boolean {
    return this._rightSelectedModes().includes(modeId);
  }

  /**
   * Check if a profile is disabled based on persona selection
   */
  isModeDisabled(profileId: number): boolean {
    const selectedPersonaId = this._selectedPersonas();
    if (selectedPersonaId === null) {
      return false;
    }
    
    const selectedPersona = this._allPersonas().find(p => p.id === selectedPersonaId);
    if (!selectedPersona) {
      return false;
    }

    const profile = this._allProfiles().find(p => p.id === profileId);
    if (profile?.mode?.name.toLowerCase() === 'car') {
      return selectedPersona.can_use_car === false;
    }
    
    return false;
  }

  /**
   * Set mobility evaluation (bewertung)
   */
  setBewertung(bewertung: 'qualitaet' | 'zeit'): void {
    this._selectedBewertung.set(bewertung);
    this.saveSettings();
  }

  toggleQualityBracket(bracket: QualityBracket): void {
    const current = this._selectedQualityBrackets();
    if (current.includes(bracket)) {
      this._selectedQualityBrackets.set(current.filter(b => b !== bracket));
    } else {
      this._selectedQualityBrackets.set([...current, bracket]);
    }
    this.saveSettings();
  }

  toggleTimeBracket(bracket: TimeBracket): void {
    const current = this._selectedTimeBrackets();
    if (current.includes(bracket)) {
      this._selectedTimeBrackets.set(current.filter(b => b !== bracket));
    } else {
      this._selectedTimeBrackets.set([...current, bracket]);
    }
    this.saveSettings();
  }

  isQualityBracketSelected(bracket: QualityBracket): boolean {
    return this.shownQualityBrackets().includes(bracket);
  }

  isTimeBracketSelected(bracket: TimeBracket): boolean {
    return this.shownTimeBrackets().includes(bracket);
  }

  setAdminLevel(adminLevel: 'state' | 'county' | 'municipality' | 'hexagon' | null): void {
    if (adminLevel === null) {
      this.setLayerModeAuto();
      return;
    }
    this.selectLayerFromUi(adminLevel);
  }

  setCurrentMapZoom(zoom: number): boolean {
    const previousZoom = this._currentMapZoom();
    const previousEffectiveLevel = this.effectiveAdminLevel();
    this._currentMapZoom.set(zoom);
    const fallbackTriggered = this.syncLayerForZoom(previousZoom);

    const effectiveLevelChanged = this.effectiveAdminLevel() !== previousEffectiveLevel;
    const roundedZoomChanged = Math.round(zoom) !== Math.round(previousZoom);
    if (effectiveLevelChanged || roundedZoomChanged) {
      this.refreshMapLayers();
    }

    return fallbackTriggered;
  }

  selectLayerFromUi(adminLevel: AdminLevel): void {
    if (!this.availableAdminLevels().includes(adminLevel)) {
      return;
    }

    if (this._layerMode() === 'manual' && this._selectedAdminLevel() === adminLevel) {
      this.setLayerModeAuto();
      return;
    }

    this._layerMode.set('manual');
    this._selectedAdminLevel.set(adminLevel);
    this.saveSettings();
    this.refreshMapLayers();
  }

  setLayerModeAuto(): void {
    this._layerMode.set('auto');
    this._selectedAdminLevel.set(null);
    this.syncLayerForZoomInternal({ emitFallbackNotice: false, persist: true });
    this.refreshMapLayers();
  }

  syncLayerForZoom(previousZoom?: number): boolean {
    return this.syncLayerForZoomInternal({ emitFallbackNotice: true, persist: true }, previousZoom);
  }

  private syncLayerForZoomInternal(
    options: { emitFallbackNotice: boolean; persist: boolean },
    previousZoom?: number
  ): boolean {
    const availableLevels = this.availableAdminLevels();
    const currentSelected = this._selectedAdminLevel();
    const zoom = this._currentMapZoom();
    const zoomingOut = previousZoom !== undefined && zoom < previousZoom;
    let fallbackTriggered = false;
    let changed = false;

    if (this._layerMode() === 'manual') {
      if (!currentSelected || !availableLevels.includes(currentSelected)) {
        this._layerMode.set('auto');
        this._selectedAdminLevel.set(null);
        fallbackTriggered = true;
        changed = true;
      } else if (zoomingOut) {
        const defaultAtZoom = this.determineDefaultAdminLevel(zoom, this.isRegiostarFilterMode());
        if (this.isAdminLevelCoarserThan(defaultAtZoom, currentSelected)) {
          this._layerMode.set('auto');
          this._selectedAdminLevel.set(null);
          changed = true;
        }
      }
    } else if (currentSelected !== null) {
      this._selectedAdminLevel.set(null);
      changed = true;
    }

    if (fallbackTriggered && options.emitFallbackNotice) {
      this._layerFallbackNoticeNonce.update(value => value + 1);
    }

    if (changed && options.persist) {
      this.saveSettings();
    }

    return fallbackTriggered;
  }

  private isAdminLevelCoarserThan(coarse: AdminLevel, fine: AdminLevel): boolean {
    return ADMIN_LEVEL_RANK[coarse] < ADMIN_LEVEL_RANK[fine];
  }

  /**
   * Share-key users may lock municipality/hexagon one admin level above the automatic layer.
   */
  private getShareKeySelectableAdminLevels(zoom: number): AdminLevel[] {
    const regiostarFilterMode = this.isRegiostarFilterMode();
    const defaultLevel = this.determineDefaultAdminLevel(zoom, regiostarFilterMode);

    if (regiostarFilterMode) {
      const levels: AdminLevel[] = ['municipality'];
      if (defaultLevel === 'municipality' || defaultLevel === 'hexagon') {
        levels.push('hexagon');
      }
      return levels;
    }

    const levels = this.getAdminLevelsUpTo(defaultLevel);
    const nextFiner = this.getNextFinerAdminLevel(defaultLevel);
    if (nextFiner === 'municipality' || nextFiner === 'hexagon') {
      levels.push(nextFiner);
    }
    return [...new Set(levels)];
  }

  private getAdminLevelsUpTo(level: AdminLevel): AdminLevel[] {
    const index = ADMIN_LEVELS.indexOf(level);
    return ADMIN_LEVELS.slice(0, index + 1);
  }

  private getNextFinerAdminLevel(level: AdminLevel): AdminLevel | null {
    const index = ADMIN_LEVELS.indexOf(level);
    if (index < 0 || index >= ADMIN_LEVELS.length - 1) {
      return null;
    }
    return ADMIN_LEVELS[index + 1];
  }

  getAdminLevelDisabledHintKey(adminLevel: AdminLevel): string | null {
    if (this.availableAdminLevels().includes(adminLevel)) {
      return null;
    }

    if (!this.isShareKeyOnly()) {
      return 'map.layerSwitcher.disabledGeneric';
    }

    if (this.isRegiostarFilterMode() && (adminLevel === 'state' || adminLevel === 'county')) {
      return 'map.layerSwitcher.disabledRegiostarFilter';
    }

    if (adminLevel === 'municipality') {
      return 'map.layerSwitcher.disabledEnforceMunicipality';
    }

    if (adminLevel === 'hexagon') {
      return 'map.layerSwitcher.disabledEnforceHexagon';
    }

    if (adminLevel === 'county') {
      return 'map.layerSwitcher.disabledZoom';
    }

    return 'map.layerSwitcher.disabledGeneric';
  }

  /** Mirrors backend `determine_admin_level` when no admin_level override is sent. */
  private determineDefaultAdminLevel(zoom: number, regiostarFilterMode: boolean): AdminLevel {
    const z = Math.round(zoom);
    if (regiostarFilterMode) {
      return z < 9 ? 'municipality' : 'hexagon';
    }
    if (z <= 7) {
      return 'state';
    }
    if (z <= 8) {
      return 'county';
    }
    if (z <= 9) {
      return 'municipality';
    }
    return 'hexagon';
  }

  /**
   * Check if bewertung is selected
   */
  isBewertungSelected(bewertung: 'qualitaet' | 'zeit'): boolean {
    return this._selectedBewertung() === bewertung;
  }

  /**
   * Open filter dialog for advanced filters
   * Disabled for share viewers whose share does not enable `filters`
   */
  async openFilterDialog(): Promise<void> {
    if (!this.canEditAdvancedFilters()) {
      return;
    }

    const dialogData: FilterDialogData = {
      selectedRegioStars: this._selectedRegioStars(),
      selectedStates: this._selectedStates(),
    };

    const { FilterDialogComponent } = await import('../layout/left/filter-dialog/filter-dialog.component');
    const dialogRef = this.dialog.open(FilterDialogComponent, {
      width: '800px',
      maxWidth: '90vw',
      data: dialogData
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this._selectedRegioStars.set(result.selectedRegioStars || []);
        this._selectedStates.set(result.selectedStates || []);
        this.saveSettings();
      }
    });
  }

  /**
   * Resets every project-scoped selection to the defaults a freshly opened project gets: all
   * project modes, single map (no compare / difference view), automatic layer, all legend
   * brackets, all states and RegioStars. Rating mode and stats level are kept, as on a switch.
   * Selected features are cleared by ProjectNavigationService.resetProjectView().
   */
  resetProjectSelections(): void {
    if (!this.projectService.project()) {
      return;
    }
    this.exitMapCompare();
    this._rightSelectedModes.set([]);

    const projectModes = [...this.getProfileIdsInProject()];
    if (projectModes.length > 0) {
      this._selectedModes.set(projectModes);
    }
    this._selectedPersonas.set(null);
    this.preselectAllRegioStars();
    this.preselectAllStates();
    this._selectedQualityBrackets.set([...ALL_QUALITY_BRACKETS]);
    this._selectedTimeBrackets.set([...this.scoreColorsService.bracketIds()]);

    if (this._layerMode() === 'manual') {
      this.setLayerModeAuto();
    }

    this.saveSettings();
  }

  /** Empty selections for a newly opened project; filled with "all" once its data is loaded. */
  private clearSelectionsForNewProject(): void {
    this._selectedModes.set([]);
    this._selectedPersonas.set(null);
    this._selectedRegioStars.set([]);
    this._selectedStates.set([]);

    // "Automatic" admin level by default on project load.
    this._selectedAdminLevel.set(null);
    this._layerMode.set('auto');
    this._selectedQualityBrackets.set([...ALL_QUALITY_BRACKETS]);
    this._selectedTimeBrackets.set([...this.scoreColorsService.bracketIds()]);
  }

  private getZoomForAdminLevel(): number {
    // Keep reactive dependency on zoom sync even when the map instance is not ready yet.
    const trackedZoom = this._currentMapZoom();
    const liveZoom = this.mapService.getMap()?.getZoom();
    if (typeof liveZoom === 'number' && Number.isFinite(liveZoom)) {
      return liveZoom;
    }
    return trackedZoom;
  }

  private resolveFiltersForMapApply(filters: ContentLayerFilters): ContentLayerFilters {
    return {
      ...filters,
      admin_level: this.effectiveAdminLevel(),
    };
  }

  private needsContentLayerFullReload(
    previousFilters: ContentLayerFilters | null,
    filters: ContentLayerFilters
  ): boolean {
    if (!previousFilters) {
      return true;
    }

    if (previousFilters.admin_level !== filters.admin_level) {
      return true;
    }

    if (previousFilters.feature_type !== filters.feature_type) {
      return true;
    }

    const previousProfileIds = [...previousFilters.profile_ids].sort((a, b) => a - b).join(',');
    const profileIds = [...filters.profile_ids].sort((a, b) => a - b).join(',');
    return previousProfileIds !== profileIds;
  }

  private mapHasContentLayer(targetMap: MapLibreMap): boolean {
    return !!targetMap.getSource('content-layer');
  }

  private requestMapApply(): void {
    // During a grace period the timer applies the latest intent when it fires.
    if (this.initialLoadTimer !== null) {
      return;
    }
    if (this.mapApplyRunning) {
      this.mapApplyRerun = true;
      return;
    }
    void this.runMapApply();
  }

  private async runMapApply(): Promise<void> {
    const token = this.mapApplyToken;
    this.mapApplyRunning = true;
    try {
      do {
        this.mapApplyRerun = false;
        await this.applyMapIntent(token);
      } while (this.mapApplyRerun && token === this.mapApplyToken);
    } catch (error) {
      console.error('Error applying map filters:', error);
      this.mapService.setMapLoading(false);
    } finally {
      if (token === this.mapApplyToken) {
        this.mapApplyRunning = false;
      }
    }
  }

  /**
   * Abandons in-flight work (its result is ignored) and a pending grace period.
   * `forgetMaps`: the maps are being replaced. Otherwise the same maps get a full reload.
   */
  private cancelMapApply(forgetMaps: boolean): void {
    this.mapApplyToken++;
    this.mapApplyRunning = false;
    this.mapApplyRerun = false;
    this.clearInitialLoadTimer();
    this.graceMaps = null;
    if (forgetMaps) {
      this.lastApplied = null;
    } else if (this.lastApplied) {
      this.lastApplied = { ...this.lastApplied, left: null, right: null };
    }
  }

  /**
   * Freshly created maps get MAP_LOAD_GRACE_MS before their first load. Returns true while
   * waiting (the timer re-requests the apply).
   */
  private awaitGrace(maps: Array<MapLibreMap | null>): boolean {
    if (this.lastApplied && sameMapInstances(this.lastApplied.maps, maps)) {
      return false;
    }
    if (this.graceMaps && sameMapInstances(this.graceMaps, maps)) {
      return false;
    }
    this.graceMaps = maps;
    this.scheduleInitialLoad(() => this.requestMapApply());
    return true;
  }

  private async applyMapIntent(token: number): Promise<void> {
    if (this._mapModeTransitionInProgress()) {
      return;
    }
    const intent = this.mapIntent();
    const generation = this.projectLoadGeneration;
    const isCurrent = () => token === this.mapApplyToken && this.isProjectLoadCurrent(generation);

    switch (intent.kind) {
      case 'waiting':
        return;
      case 'none':
        if (this.lastApplied) {
          this.mapService.removeContentLayer();
          this.lastApplied = null;
        }
        return;
      case 'single':
        return this.applySingle(intent.left, isCurrent);
      case 'compare':
        return this.applyCompare(intent.left, intent.right, isCurrent);
      case 'difference':
        return this.applyDifference(intent.left, intent.right, isCurrent);
    }
  }

  /** The applied state for this kind on these maps, or null (other kind or other maps). */
  private appliedOn(kind: AppliedMapState['kind'], maps: Array<MapLibreMap | null>): AppliedMapState | null {
    const last = this.lastApplied;
    return last && last.kind === kind && sameMapInstances(last.maps, maps) ? last : null;
  }

  private async applySingle(filters: ContentLayerFilters, isCurrent: () => boolean): Promise<void> {
    const map = this.mapService.getMap();
    const maps = [map];
    if (this.awaitGrace(maps)) {
      return;
    }
    const last = this.appliedOn('single', maps);
    if (last && sameContentLayerFilters(last.left, filters)) {
      return;
    }
    // A new layer band needs new layers; other changes update the existing source.
    const fullReload = !last?.left || last.left.admin_level !== filters.admin_level;
    const applied = await this.applyContentLayer(map, filters, fullReload);
    if (applied && isCurrent()) {
      this.lastApplied = { kind: 'single', maps, left: filters, right: null };
    }
  }

  private async applyCompare(
    left: ContentLayerFilters,
    right: ContentLayerFilters,
    isCurrent: () => boolean
  ): Promise<void> {
    const leftMap = this.mapService.getMap();
    const rightMap = this.mapService.getCompareRightMap();
    if (!this._compareMapsReady() || !leftMap || !rightMap) {
      return;
    }
    const maps = [leftMap, rightMap];
    if (this.awaitGrace(maps)) {
      return;
    }
    const last = this.appliedOn('compare', maps);
    const leftChanged = !sameContentLayerFilters(last?.left, left);
    const rightChanged = !sameContentLayerFilters(last?.right, right);
    if (!leftChanged && !rightChanged) {
      return;
    }

    const tasks: Promise<boolean>[] = [];
    if (leftChanged) {
      tasks.push(this.applyContentLayer(leftMap, left, this.needsContentLayerFullReload(last?.left ?? null, left)));
    }
    if (rightChanged) {
      tasks.push(this.applyContentLayer(rightMap, right, this.needsContentLayerFullReload(last?.right ?? null, right)));
    }
    let applied = (await Promise.all(tasks)).every(Boolean);
    if (rightChanged && isCurrent() && !this.mapHasContentLayer(rightMap)) {
      applied = await this.applyContentLayer(rightMap, right, true);
    }
    if (applied && isCurrent()) {
      leftMap.resize();
      rightMap.resize();
      this.lastApplied = { kind: 'compare', maps, left, right };
    }
  }

  private async applyDifference(
    left: ContentLayerFilters,
    right: ContentLayerFilters,
    isCurrent: () => boolean
  ): Promise<void> {
    const map = this.mapService.getMap();
    if (!this._compareMapsReady() || !map || this.mapService.hasCompareMaps()) {
      return;
    }
    const maps = [map];
    if (this.awaitGrace(maps)) {
      return;
    }
    const last = this.appliedOn('difference', maps);
    if (last && sameContentLayerFilters(last.left, left) && sameContentLayerFilters(last.right, right)) {
      return;
    }
    const fullReload =
      !last ||
      !this.mapService.hasDifferenceLayers(map) ||
      this.needsContentLayerFullReload(last.left, left) ||
      this.needsContentLayerFullReload(last.right, right);

    this.mapService.setMapLoading(true);
    const leftToApply = this.resolveFiltersForMapApply(left);
    const rightToApply = this.resolveFiltersForMapApply(right);
    let applied = true;
    if (fullReload) {
      applied = await this.mapService.loadDifferenceLayersOnMap(map, leftToApply, rightToApply, false);
      if (applied) {
        map.resize();
      }
    } else {
      await this.mapService.updateDifferenceLayersOnMap(map, leftToApply, rightToApply);
    }
    if (applied && isCurrent()) {
      this.lastApplied = { kind: 'difference', maps, left, right };
    }
  }

  /** Loads (full reload) or updates the content layer on a map, or on the stored style without one. */
  private async applyContentLayer(
    map: MapLibreMap | null,
    filters: ContentLayerFilters,
    fullReload: boolean
  ): Promise<boolean> {
    this.mapService.setMapLoading(true);
    const filtersToApply = this.resolveFiltersForMapApply(filters);
    if (map) {
      if (fullReload) {
        const loaded = await this.mapService.loadContentLayerOnMap(map, filtersToApply, false, false);
        if (loaded) {
          map.resize();
        }
        return loaded;
      }
      await this.mapService.updateContentLayerOnMap(map, filtersToApply);
      return true;
    }
    if (fullReload) {
      await this.mapService.loadContentLayer(filtersToApply, false);
    } else {
      await this.mapService.updateContentLayerTiles(filtersToApply);
    }
    return true;
  }

  /**
   * Re-applies the stored (localStorage) selections for the first project of a session, when
   * they were made in that project. Values are validated against the project when its profiles
   * and catalogs arrive. Returns false when nothing is stored for this project.
   */
  private restoreStoredSelections(projectId: number): boolean {
    const settings = this.settingsService.loadSettings();
    if (!settings || settings.selectionsProjectId !== projectId) {
      return false;
    }
    this._selectedModes.set([...(settings.verkehrsmittel ?? [])]);
    this._selectedPersonas.set(null);
    this._selectedRegioStars.set([...(settings.filters?.regiostars ?? [])]);
    this._selectedStates.set([...(settings.filters?.states ?? [])]);

    const manualLayer = settings.layerMode === 'manual' ? settings.adminLevel ?? null : null;
    this._layerMode.set(manualLayer ? 'manual' : 'auto');
    this._selectedAdminLevel.set(manualLayer);

    const quality = (settings.legendBrackets?.quality ?? [])
      .filter((b): b is QualityBracket => ALL_QUALITY_BRACKETS.includes(b as QualityBracket));
    this._selectedQualityBrackets.set(quality.length > 0 ? [...new Set(quality)] : [...ALL_QUALITY_BRACKETS]);

    // Time brackets depend on the project's score colours, so validate them now.
    const availableTime = this.scoreColorsService.bracketIds();
    const time = (settings.legendBrackets?.time ?? []).filter(b => availableTime.includes(b));
    this._selectedTimeBrackets.set(time.length > 0 ? [...new Set(time)] : [...availableTime]);
    return true;
  }

  /**
   * Load the settings that are not tied to a project (rating mode, stats level) from
   * localStorage. Project-scoped selections are restored per project by restoreStoredSelections().
   */
  private loadSettings(): void {
    const settings = this.settingsService.loadSettings();
    this._settingsLoaded = settings !== null && settings !== undefined;
    if (settings) {
      if (settings.statsLevel === 'state' || settings.statsLevel === 'county' || settings.statsLevel === 'municipality') {
        this._statsLevel.set(settings.statsLevel);
      }
      this._selectedBewertung.set((settings.bewertung === 'zeit' ? 'zeit' : 'qualitaet') as 'qualitaet' | 'zeit');
    }
  }

  /**
   * Save current settings to localStorage
   */
  private saveSettings(): void {
    this.settingsService.saveSettings({
      selectionsProjectId: this.projectService.project()?.id ?? null,
      verkehrsmittel: [...this._selectedModes()],
      bewertung: this._selectedBewertung(),
      adminLevel: this._layerMode() === 'manual' ? this._selectedAdminLevel() : null,
      layerMode: this._layerMode(),
      legendBrackets: {
        quality: [...this._selectedQualityBrackets()],
        time: [...this._selectedTimeBrackets()]
      },
      filters: {
        activities: [],
        personas: this._selectedPersonas(),
        regiostars: [...this._selectedRegioStars()],
        states: [...this._selectedStates()]
      }
    });
  }
}
