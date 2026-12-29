import { Injectable } from '@angular/core';

export interface UserSettings {
  expanded: boolean;
  verkehrsmittel: number[];
  bewertung: string | null;
  statsLevel?: 'municipality' | 'county' | 'state';
  adminLevel?: 'state' | 'county' | 'municipality' | 'hexagon' | null;
  layerMode?: 'auto' | 'manual';
  legendBrackets?: {
    quality: Array<'A' | 'B' | 'C' | 'D' | 'E' | 'F'>;
    time: string[];
  };
  /**
   * Project the stored selections (modes, layer, legend brackets, filters) were made in.
   * They are only restored when the same project is opened again.
   */
  selectionsProjectId?: number | null;
  /** Highest tutorial version the user finished or skipped. */
  tutorialVersionSeen?: number;
  /** The mobile map settings were opened once, so their button no longer asks for attention. */
  mobileSettingsOpened?: boolean;
  filters: {
    activities: number[];
    personas: number | number[] | null; // Support both old array format and new single value format
    regiostars: number[];
    states: number[];
  };
}

@Injectable({
  providedIn: 'root'
})
export class SettingsService {
  private readonly SETTINGS_KEY = 'user_settings';

  /**
   * Load user settings from localStorage
   */
  loadSettings(): UserSettings | null {
    try {
      const stored = localStorage.getItem(this.SETTINGS_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (error) {
      console.error('Error loading settings from localStorage:', error);
    }
    return null;
  }

  /**
   * Save user settings to localStorage
   */
  saveSettings(settings: Partial<UserSettings>): void {
    try {
      const current = this.loadSettings() || this.getDefaultSettings();
      const merged = { ...current, ...settings };
      localStorage.setItem(this.SETTINGS_KEY, JSON.stringify(merged));
    } catch (error) {
      console.error('Error saving settings to localStorage:', error);
    }
  }

  /**
   * Get default settings
   */
  getDefaultSettings(): UserSettings {
    return {
      expanded: false,
      verkehrsmittel: [],
      bewertung: 'qualitaet',
      statsLevel: 'county',
      layerMode: 'auto',
      legendBrackets: {
        quality: ['A', 'B', 'C', 'D', 'E', 'F'],
        time: []
      },
      filters: {
        activities: [],
        personas: null,
        regiostars: [],
        states: []
      }
    };
  }

  /**
   * Clear all settings
   */
  clearSettings(): void {
    localStorage.removeItem(this.SETTINGS_KEY);
  }
}
