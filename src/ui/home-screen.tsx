import { Button } from '@mantine/core';

import type { GeneratedMap } from '@/board/generate-map';
import type { MatchPreferences } from '@/game/match-preferences';

import { EnemySettings } from './enemy-settings';
import { MapOptions } from './map-options';
import { MapPreview } from './map-preview';
import { UpgradeOptions } from './upgrade-options';
import './home.css';

export function HomeScreen({
  map,
  preferences,
  onChange,
  onReroll,
  onPlay,
  onEditLogic,
  onHistory,
  workloadEnabled,
  onWorkloadChange,
}: {
  onHistory?: () => void;
  onEditLogic: (enemy: string, name: string) => void;
  map: GeneratedMap;
  preferences: MatchPreferences;
  onChange: (value: MatchPreferences) => void;
  onReroll: () => void;
  onPlay: () => void;
  workloadEnabled: boolean;
  onWorkloadChange: (enabled: boolean) => void;
}) {
  const selected = preferences.upgrades.player ?? [];
  return (
    <section className="home-screen" aria-labelledby="home-title">
      <div className="home-scroll">
        <div className="home-body">
          <section className="home-settings" aria-label="Match settings">
            <MapOptions
              settings={preferences.map}
              onChange={(value) => onChange({ ...preferences, map: value })}
            />
            <div className="home-advanced-settings">
              <details className="home-settings-section">
                <summary>
                  <span>Your upgrades</span>
                  <span className="home-summary-count">
                    {selected.length ? `${selected.length} enabled` : 'None enabled'}
                  </span>
                </summary>
                <div className="home-upgrade-list">
                  <UpgradeOptions
                    factionId="player"
                    selected={selected}
                    onChange={(ids) =>
                      onChange({
                        ...preferences,
                        upgrades: { ...preferences.upgrades, player: ids },
                      })
                    }
                  />
                </div>
              </details>
              <EnemySettings
                onEditLogic={onEditLogic}
                map={map}
                upgrades={preferences.upgrades}
                onUpgrades={(value) => onChange({ ...preferences, upgrades: value })}
                aiBehaviors={preferences.aiBehaviors}
                onAiBehaviors={(value) => onChange({ ...preferences, aiBehaviors: value })}
              />
            </div>
            <div className="flex items-center gap-1.5">
              {onHistory && (
                <Button variant="subtle" color="#53645a" mih={44} onClick={onHistory}>
                  History
                </Button>
              )}
              <Button
                variant={workloadEnabled ? 'light' : 'subtle'}
                color={workloadEnabled ? '#267c72' : '#53645a'}
                mih={44}
                aria-pressed={workloadEnabled}
                onClick={() => onWorkloadChange(!workloadEnabled)}
              >
                Workload
              </Button>
            </div>
            <div className="home-play-slot">
              <Button
                className="home-reroll"
                variant="outline"
                color="#267c72"
                radius="xl"
                mih={44}
                onClick={onReroll}
                aria-label="Reroll"
              >
                ↻ Reroll
              </Button>
              <Button
                className="home-play"
                color="#267c72"
                // Preserve the existing Home keyboard entry point.
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                fullWidth
                radius="xl"
                mih={44}
                onClick={onPlay}
              >
                Play{' '}
                <span className="home-play-arrow" aria-hidden="true">
                  ↗
                </span>
              </Button>
            </div>
          </section>
          <section className="home-preview" aria-label="Map preview">
            <div className="home-preview-heading home-section-label">Preview</div>
            <div className="home-map-frame">
              <MapPreview map={map} />
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
