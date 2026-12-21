// apps/desktop/src/features/games/GamesPage.tsx

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Game } from "@/types/games";

import { MAX_NOTE_LENGTH, formatDuration, summarizePlay } from "./playTime";
import { useGames } from "./useGames";

function NoteBox({ saved, onSave }: { saved: string; onSave: (text: string) => Promise<void> }) {
  const [text, setText] = useState(saved);
  const [status, setStatus] = useState<string | null>(null);

  async function commit() {
    if (text === saved) return;
    try {
      await onSave(text);
      setStatus("Saved");
    } catch {
      setStatus("Could not save");
    }
  }

  return (
    <div className="space-y-1">
      <textarea
        className="w-full rounded-md border bg-background p-2 text-sm"
        rows={2}
        maxLength={MAX_NOTE_LENGTH}
        placeholder="Notes: what you want from this game (for example: max FPS, 1% lows, stable 60)"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setStatus(null);
        }}
        onBlur={() => void commit()}
      />
      {status && <p className="text-xs text-muted-foreground">{status}</p>}
    </div>
  );
}

export default function GamesPage() {
  const { library, state, scanning, error, rescan, saveNote } = useGames();
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    if (!library) return [];
    const play = state ? summarizePlay(state) : {};
    const q = query.trim().toLowerCase();

    return library.games
      .filter((g) => !q || g.name.toLowerCase().includes(q))
      .map((game: Game) => ({
        game,
        running: state ? game.id in state.active : false,
        play: play[game.id] ?? { totalMs: 0, sessionCount: 0, lastPlayedAt: null },
        note: state?.notes[game.id] ?? "",
      }))
      .sort(
        (a, b) =>
          Number(b.running) - Number(a.running) ||
          (b.play.lastPlayedAt ?? 0) - (a.play.lastPlayedAt ?? 0) ||
          a.game.name.localeCompare(b.game.name)
      );
  }, [library, state, query]);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Gaming</h1>
          <p className="text-muted-foreground">
            Your installed games are found automatically. Play time is tracked while Pulse AI runs.
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={scanning} onClick={() => void rescan()}>
          {scanning ? "Scanning…" : "Scan again"}
        </Button>
      </div>

      {error && <p className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <Input
          className="max-w-xs"
          placeholder="Search games…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {library && (
          <p className="text-sm text-muted-foreground">
            {library.games.length} games · Steam {library.sources.steam.found ? `(${library.sources.steam.libraries} libraries)` : "not found"} ·
            Epic {library.sources.epic.found ? "found" : "not found"}
          </p>
        )}
      </div>

      {!library && <p className="text-sm text-muted-foreground">Looking for your games…</p>}
      {library && rows.length === 0 && <p className="text-sm text-muted-foreground">No games found.</p>}

      <div className="space-y-3">
        {rows.map(({ game, running, play, note }) => (
          <Card key={game.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold">{game.name}</h2>
                  <span className="rounded-full border px-2 py-0.5 text-xs capitalize">{game.source}</span>
                  {running && (
                    <span className="rounded-full bg-green-500/10 px-2 py-0.5 text-xs text-green-600">Running now</span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {play.sessionCount > 0
                    ? `${formatDuration(play.totalMs)} played · ${play.sessionCount} ${play.sessionCount === 1 ? "session" : "sessions"} · last ${
                        play.lastPlayedAt ? new Date(play.lastPlayedAt).toLocaleDateString() : "—"
                      }`
                    : "Not played yet"}
                </p>
              </div>
              <p className="break-all text-xs text-muted-foreground">
                {game.installDir}
                {game.sizeBytes ? ` · ${(game.sizeBytes / 1e9).toFixed(1)} GB` : ""}
              </p>
              <NoteBox key={`${game.id}:${note}`} saved={note} onSave={(text) => saveNote(game.id, text)} />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}