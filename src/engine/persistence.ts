import type { TileSide, GameSettings, RulesProfile } from './types';

const KEYS = {
  TILE_LIBRARY: 'rr_tile_library',
  SETTINGS: 'rr_settings',
  LAST_GAME: 'rr_last_game',
  SAVED_BOARDS: 'rr_saved_boards',
} as const;

export function saveTileLibrary(tiles: TileSide[]): void {
  localStorage.setItem(KEYS.TILE_LIBRARY, JSON.stringify(tiles));
}

export function loadTileLibrary(): TileSide[] {
  const data = localStorage.getItem(KEYS.TILE_LIBRARY);
  return data ? JSON.parse(data) : [];
}

export function saveSettings(settings: GameSettings): void {
  localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
}

export const DEFAULT_SETTINGS: GameSettings = {
  includeBlackRobot: true,
  includeDiagonalBarriers: false,
  requireRicochet: false,
  haptics: true,
  showTimer: true,
};

export function loadSettings(): GameSettings {
  try {
    const data = localStorage.getItem(KEYS.SETTINGS);
    return { ...DEFAULT_SETTINGS, ...(data ? JSON.parse(data) : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Rules the solver should play by, from the saved settings. */
export function loadRules(): RulesProfile {
  const s = loadSettings();
  return {
    includeBlackRobot: s.includeBlackRobot,
    includeDiagonalBarriers: s.includeDiagonalBarriers,
    // One-move solutions always count (Stephen's house rule), so an old saved
    // "Require Ricochet" setting no longer forces two moves.
    requireRicochet: false,
  };
}

export function saveLastGame(state: unknown): void {
  localStorage.setItem(KEYS.LAST_GAME, JSON.stringify(state));
}

export function loadLastGame(): unknown | null {
  const data = localStorage.getItem(KEYS.LAST_GAME);
  return data ? JSON.parse(data) : null;
}

export function exportToJson(data: unknown): string {
  return JSON.stringify(data, null, 2);
}

export function importFromJson<T>(json: string): T {
  return JSON.parse(json);
}
