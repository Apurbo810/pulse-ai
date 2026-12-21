// apps/desktop/src/features/games/useGames.ts

import { useCallback, useEffect, useState } from "react";

import type { GameLibrary, GamesState } from "@/types/games";

const message = (e: unknown) =>
  e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "") : String(e);

export function useGames() {
  const [library, setLibrary] = useState<GameLibrary | null>(null);
  const [state, setState] = useState<GamesState | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    window.games
      .library()
      .then((l) => alive && setLibrary(l))
      .catch((e) => alive && setError(message(e)));

    const poll = () =>
      window.games
        .state()
        .then((s) => alive && setState(s))
        .catch((e) => alive && setError(message(e)));

    void poll();
    const timer = setInterval(() => void poll(), 5000); // reads memory only
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const rescan = useCallback(async () => {
    setScanning(true);
    setError(null);
    try {
      setLibrary(await window.games.library(true));
      setState(await window.games.refresh());
    } catch (e) {
      setError(message(e));
    } finally {
      setScanning(false);
    }
  }, []);

  const saveNote = useCallback(async (gameId: string, text: string) => {
    await window.games.setNote(gameId, text);
    setState((prev) => {
      if (!prev) return prev;
      const notes = { ...prev.notes };
      if (text.trim() === "") delete notes[gameId];
      else notes[gameId] = text;
      return { ...prev, notes };
    });
  }, []);

  return { library, state, scanning, error, rescan, saveNote };
}