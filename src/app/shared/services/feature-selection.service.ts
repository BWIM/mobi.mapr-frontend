import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type MapCompareSide = 'left' | 'right';

export interface MapLibreFeatureData {
  properties: {
    name?: string;
    score?: number;
    index?: number;
    [key: string]: any;
  };
  geometry?: any;
  id?: string | number;
}

@Injectable({
  providedIn: 'root'
})
export class FeatureSelectionService {
  // MapLibre feature selection
  private selectedMapLibreFeatureSource = new BehaviorSubject<MapLibreFeatureData | null>(null);
  selectedMapLibreFeature$ = this.selectedMapLibreFeatureSource.asObservable();

  private selectedMapLibreFeatureSideSource = new BehaviorSubject<MapCompareSide>('left');
  selectedMapLibreFeatureSide$ = this.selectedMapLibreFeatureSideSource.asObservable();

  // Second feature for comparison
  private selectedMapLibreFeature2Source = new BehaviorSubject<MapLibreFeatureData | null>(null);
  selectedMapLibreFeature2$ = this.selectedMapLibreFeature2Source.asObservable();

  setSelectedMapLibreFeature(feature: MapLibreFeatureData | null, side: MapCompareSide = 'left') {
    // Side must be updated first: feature subscribers run synchronously and read
    // getSelectedMapLibreFeatureSide() to choose the left/right profile.
    this.selectedMapLibreFeatureSideSource.next(side);
    this.selectedMapLibreFeatureSource.next(feature);
  }

  getCurrentMapLibreFeature(): MapLibreFeatureData | null {
    return this.selectedMapLibreFeatureSource.getValue();
  }

  getSelectedMapLibreFeatureSide(): MapCompareSide {
    return this.selectedMapLibreFeatureSideSource.getValue();
  }

  setSelectedMapLibreFeature2(feature: MapLibreFeatureData | null) {
    this.selectedMapLibreFeature2Source.next(feature);
  }

  clearComparison() {
    this.selectedMapLibreFeature2Source.next(null);
  }

  /** Drops both selected features (e.g. when another project is opened or the view is reset). */
  clearAll() {
    this.selectedMapLibreFeature2Source.next(null);
    this.setSelectedMapLibreFeature(null);
  }
} 