import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { FieldCanvas } from './board/field-canvas';
import { generateMap, enemyIds, newMapSeed } from './board/generate-map';
import { readWorkloadPreference, writeWorkloadPreference } from './board/workload-preference';
import type { SessionObserver } from './game/events';
import {
  normalizeMatchPreferences,
  readMatchPreferences,
  writeMatchPreferences,
  type GeneratedMatch,
  type MatchPreferences,
} from './game/match-preferences';
import { clearSavedGame, readSavedGame, writeSavedGame } from './game/persistence';
import { createSnapshotSaver } from './game/snapshot-saver';
import { compileRoundSetup, type RoundSetup } from './game/upgrades/compile';
import { createHistoryStore } from './match-history/app/history-store';
import { localHistory } from './match-history/infra/local-history';
import { HistoryScreen } from './match-history/ui/containers/history-screen';
import { ResultNote } from './match-history/ui/containers/result-note';
import type { AppUpdates } from './pwa/app-updates';
import { AppHeader } from './ui/app-header';
import { BotEditorEntry } from './ui/bot-editor-entry';
import { ConnectionBadge } from './ui/connection-badge';
import { HomeScreen } from './ui/home-screen';

type ActiveSetup = RoundSetup & { readonly generated?: GeneratedMatch };
export function App({ updates }: { updates: AppUpdates }) {
  const [historyStore] = useState(() =>
    createHistoryStore(
      localHistory({
        getItem: (key) => window.localStorage.getItem(key),
        setItem: (key, value) => window.localStorage.setItem(key, value),
      }),
      import.meta.env.VITE_GAME_VERSION ?? 'development',
    ),
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [workloadEnabled, setWorkloadEnabled] = useState(readWorkloadPreference);
  useEffect(() => {
    const flush = () => historyStore.flush();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      historyStore.flush();
    };
  }, [historyStore]);
  const [editor, setEditor] = useState<{ enemy: string; name: string } | null>(null);
  const [saved, setSaved] = useState(() => readSavedGame());
  const [preferences, setPreferences] = useState(() =>
    saved?.generated
      ? normalizeMatchPreferences(saved.generated.preferences)
      : readMatchPreferences(),
  );
  const [previewSeed, setPreviewSeed] = useState(newMapSeed);
  const [setup, setSetup] = useState<ActiveSetup | null>(() =>
    saved
      ? {
          territories: saved.territories,
          river: saved.state.river,
          terrain: saved.state.terrain,
          relay: saved.state.relay,
          rules: saved.state.rules,
          ai: saved.ai ?? {},
          generated: saved.generated,
        }
      : null,
  );
  const lastSeed = useRef(saved?.generated?.seed ?? previewSeed);
  const preview = useMemo(
    () => generateMap(preferences.map, previewSeed),
    [preferences.map, previewSeed],
  );
  const observer = useMemo<SessionObserver>(() => {
    let bound = false;
    return {
      start(state, restored, restart) {
        const checkpoint = !restart
          ? bound
            ? historyStore.checkpoint(state.elapsedMs)
            : restored
              ? saved?.logCheckpoint
              : undefined
          : undefined;
        historyStore.start(
          {
            territories: setup?.territories ?? state.territories,
            rules: state.rules,
            river: state.river,
            terrain: state.terrain,
            relay: state.relay,
            homeCityIds: state.homeCityIds,
            supplyRoutes: state.supplyRoutes,
            aiPlans: state.aiPlans,
            ai: setup?.ai,
            generated: setup?.generated,
            controller:
              import.meta.env.DEV && new URLSearchParams(location.search).get('bot') === 'mdsl'
                ? 'mdsl'
                : 'utility',
          },
          state.elapsedMs,
          checkpoint,
          restored,
        );
        bound = true;
      },
      event: historyStore.event,
    };
  }, [historyStore, setup, saved]);
  const saveSnapshot = useMemo(
    () =>
      createSnapshotSaver((state, phase) => {
        if (setup)
          writeSavedGame({
            state,
            territories: setup.territories,
            ai: setup.ai,
            phase,
            generated: setup.generated,
            logCheckpoint: historyStore.checkpoint(state.elapsedMs),
          });
      }),
    [setup, historyStore],
  );
  const leaveGame = useCallback(() => {
    historyStore.interrupt();
    clearSavedGame();
    setSaved(null);
    setSetup(null);
  }, [historyStore]);
  function changePreferences(value: MatchPreferences) {
    setPreferences(value);
    writeMatchPreferences(value);
  }
  function nextSeed() {
    const seed = newMapSeed();
    lastSeed.current = seed === lastSeed.current ? (seed + 1) >>> 0 : seed;
    return lastSeed.current;
  }
  function startPreviewGame(preferences: MatchPreferences) {
    const active = ['player', ...enemyIds(preferences.map.enemies)];
    const upgrades = Object.fromEntries(
      Object.entries(preferences.upgrades).filter(([id]) => active.includes(id)),
    );
    const behaviors = Object.fromEntries(
      Object.entries(preferences.aiBehaviors).filter(([id]) => active.includes(id)),
    );
    const compiled = compileRoundSetup(
      preview.territories,
      upgrades,
      undefined,
      behaviors,
      preview.river,
      preview.terrain,
    );
    clearSavedGame();
    setSaved(null);
    setSetup({ ...compiled, relay: preview.relay, generated: { seed: preview.seed, preferences } });
  }
  function changeWorkloadPreference(enabled: boolean) {
    setWorkloadEnabled(enabled);
    writeWorkloadPreference(enabled);
  }
  return (
    <>
      <main className="app-safe-area flex h-full min-h-0 w-full flex-col">
        <div className="app-viewport">
          <div className={`app-shell${setup ? ' app-shell--playing' : ' app-shell--home'}`}>
            <AppHeader workloadEnabled={!!setup && workloadEnabled}>
              <ConnectionBadge updates={updates} playing={!!setup} editing={!!editor} />
            </AppHeader>
            {setup ? (
              <section className="flex min-h-0 flex-1 flex-col">
                <FieldCanvas
                  key={setup.generated?.seed ?? 'restored'}
                  territories={setup.territories}
                  river={setup.river}
                  terrain={setup.terrain}
                  relay={setup.relay}
                  rules={setup.rules}
                  ai={setup.ai}
                  initialState={saved?.state}
                  initialPhase={saved?.phase}
                  onSnapshot={saveSnapshot}
                  observer={observer}
                  workloadEnabled={workloadEnabled}
                  resultNote={<ResultNote store={historyStore} />}
                  onHome={leaveGame}
                />
              </section>
            ) : historyOpen ? (
              <HistoryScreen store={historyStore} onBack={() => setHistoryOpen(false)} />
            ) : editor ? (
              <BotEditorEntry
                key={editor.enemy}
                enemy={editor.enemy}
                name={editor.name}
                onClose={() => setEditor(null)}
              />
            ) : (
              <HomeScreen
                onHistory={() => setHistoryOpen(true)}
                workloadEnabled={workloadEnabled}
                onWorkloadChange={changeWorkloadPreference}
                onEditLogic={(enemy, name) => setEditor({ enemy, name })}
                map={preview}
                preferences={preferences}
                onChange={changePreferences}
                onReroll={() => setPreviewSeed(nextSeed())}
                onPlay={() => startPreviewGame(preferences)}
              />
            )}
          </div>
        </div>
      </main>
    </>
  );
}
