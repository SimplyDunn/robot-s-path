import type { TileSide, GameSettings } from './types';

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

export function loadSettings(): GameSettings {
  const data = localStorage.getItem(KEYS.SETTINGS);
  return data ? JSON.parse(data) : {
    includeBlackRobot: false,
    includeDiagonalBarriers: false,
    requireRicochet: true,
    haptics: true,
    showTimer: true,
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
