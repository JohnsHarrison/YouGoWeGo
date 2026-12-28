import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { DEFAULT_PALETTE, type Palette, PALETTES } from '@/constants/theme';

const STORAGE_KEY = 'megowego.palette';

type PaletteState = {
  palette: Palette;
  /** Switches the whole app to another palette and remembers it on this device. */
  setPalette: (id: string) => void;
  /** False until the saved choice has been read. */
  ready: boolean;
};

const PaletteContext = createContext<PaletteState>({
  palette: DEFAULT_PALETTE,
  setPalette: () => {},
  ready: true,
});

export function PaletteProvider({ children }: { children: ReactNode }) {
  const [palette, setPaletteState] = useState<Palette>(DEFAULT_PALETTE);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((id) => {
        const saved = PALETTES.find((p) => p.id === id);
        if (saved && !cancelled) setPaletteState(saved);
      })
      // Storage can fail (e.g. private browsing); fall back to the default palette.
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setPalette = useCallback((id: string) => {
    const next = PALETTES.find((p) => p.id === id);
    if (!next) return;
    setPaletteState(next);
    AsyncStorage.setItem(STORAGE_KEY, id).catch(() => {});
  }, []);

  return (
    <PaletteContext.Provider value={{ palette, setPalette, ready }}>
      {children}
    </PaletteContext.Provider>
  );
}

export function usePalette() {
  return useContext(PaletteContext);
}
