import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';

import { ActionIcon, Button, createTheme, Group, MantineProvider } from '@mantine/core';
import { IconHome, IconListDetails, IconPlayerPause, IconPlayerPlay, IconRefresh } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';

const params = new URLSearchParams(location.search);
if (params.get('embed') === '1') document.body.dataset.devPreview = 'true';
if (import.meta.env.DEV) seedAgentationSettings();
const theme = createTheme({ fontFamily: 'system-ui, sans-serif', defaultRadius: 'md' });

const cities = [
  [83, 61, 43, '#267c72'], [210, 55, 39, '#bd624e'], [296, 101, 28, '#bd624e'],
  [69, 173, 21, '#267c72'], [188, 156, 16, '#ae9b69'], [269, 231, 40, '#bd624e'],
  [53, 296, 47, '#267c72'], [146, 269, 12, '#ae9b69'], [198, 355, 30, '#267c72'],
  [309, 365, 34, '#bd624e'], [96, 404, 28, '#267c72'], [254, 431, 19, '#ae9b69'],
] as const;

function Battlefield() {
  return (
    <svg className="field" viewBox="0 0 360 480" role="img" aria-label="Illustrative Dotfield battlefield">
      <defs>
        <pattern id="field-dots" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="12" r="0.7" fill="#aebaad" />
        </pattern>
      </defs>
      <rect width="360" height="480" fill="#ebefe6" />
      <path d="M0 0H147L155 100L120 213L155 316L117 480H0Z M117 480L155 316L218 308L238 389L206 480Z" fill="#dcebe1" />
      <path d="M147 0H360V285L244 278L222 192L247 119L155 100Z M360 285V480H305L238 389L218 308L244 278Z" fill="#f1e2d9" />
      <path d="M147 0L155 100L120 213L155 316L117 480 M0 116L155 100L247 119L360 156 M0 239L120 213L222 192L247 119 M155 316L218 308L244 278L222 192 M244 278L360 285 M218 308L238 389L305 480 M238 389L206 480" fill="none" stroke="#c6d0c3" />
      <rect width="360" height="480" fill="url(#field-dots)" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <g key={i}>
          <circle cx={83 + i * 7} cy={175 - i * 1.4} r="2.2" fill="#267c72" />
          <circle cx={259 - i * 5} cy={228 - i * 4} r="2.2" fill="#bd624e" />
        </g>
      ))}
      {cities.map(([x, y, units, color]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="16" fill="#fbfcfa" stroke={color} strokeWidth="1.7" />
          <text x={x} y={y} fill={color} dy=".35em" textAnchor="middle" fontSize="12" fontWeight="700">{units}</text>
        </g>
      ))}
    </svg>
  );
}

const rates = [
  ['Board', 'Board render', 42],
  ['Sim', 'Simulation', 91],
  ['AI', 'AI worker', 380],
] as const;

function WorkloadReadout({ warming, paused }: { warming: boolean; paused: boolean }) {
  const status = paused ? 'Paused' : null;
  return (
    <section className="workload" aria-label="Match workload" data-element="Match workload readout">
      <dl className="rates">
        {rates.map(([short, label, rate]) => (
          <div className="rate" key={label} data-element={label}>
            <dt><span aria-hidden="true">{short}</span><span className="sr-only">{label}</span></dt>
            <dd>{warming ? '—' : rate}<span className="sr-only">{!warming && ' milliseconds per second'}</span></dd>
          </div>
        ))}
      </dl>
      {status && <span className="rate-caption">{status}</span>}
    </section>
  );
}

function HomeSetup({ enabled, onToggle, onPlay }: { enabled: boolean; onToggle: () => void; onPlay: () => void }) {
  return (
    <main className="mock-home" aria-label="Match setup mockup">
      <strong className="home-brand"><i />dotfield</strong>
      <div className="home-columns">
        <section className="home-options" aria-label="Match setup">
          <div className="home-kicker">Your match</div>
          <div className="home-setting-label">Layout</div>
          <div className="home-segments"><b>Frontier</b><span>Courtyard</span><span>Open field</span></div>
          <div className="home-setting-label">Cities <span>24</span></div>
          <div className="home-range" aria-hidden="true"><i /></div>
          <div className="home-setting-label">Enemies</div>
          <div className="home-segments"><span>1</span><span>2</span><b>3</b><span>4</span></div>
          <div className="home-kicker field-options">On the field</div>
          <div className="home-options-list"><span>Mountains</span><span>River &amp; bridges</span><span>Slow Zone</span><span>Factory</span><span>Relay</span></div>
          <div className="home-row">Your upgrades <span>None enabled　+</span></div>
          <div className="home-row">Enemy settings <span>+</span></div>
          <Group gap={6} wrap="nowrap" className="home-secondary">
            <span className="history-context" aria-hidden="true">History</span>
            <Button
              variant={enabled ? 'light' : 'subtle'}
              color={enabled ? '#267c72' : '#53645a'}
              mih={44}
              aria-pressed={enabled}
              onClick={onToggle}
              data-element="Home workload toggle"
            >
              Workload
            </Button>
          </Group>
          <Group gap={8} wrap="nowrap">
            <span className="reroll-context" aria-hidden="true">↻ Reroll</span>
            <Button className="play-mock" color="#267c72" radius="xl" mih={44} onClick={onPlay}>Play ↗</Button>
          </Group>
        </section>
        <section aria-label="Map preview" className="home-field-preview">
          <div className="home-kicker">Preview</div>
          <Battlefield />
        </section>
      </div>
    </main>
  );
}

function MatchWorkloadMockup() {
  const state = params.get('state') ?? 'home';
  const [playing, setPlaying] = useState(state !== 'home');
  const [enabled, setEnabled] = useState(state !== 'home' && state !== 'off');
  const [paused, setPaused] = useState(state === 'paused');
  const [warming, setWarming] = useState(state === 'warming');
  useEffect(() => {
    if (!playing || !enabled || !warming || paused) return;
    const timer = window.setTimeout(() => setWarming(false), 10_000);
    return () => window.clearTimeout(timer);
  }, [enabled, playing, warming, paused]);

  function startMatch() {
    setWarming(true);
    setPaused(false);
    setPlaying(true);
  }
  if (!playing) return <HomeSetup enabled={enabled} onToggle={() => setEnabled(!enabled)} onPlay={startMatch} />;

  return (
    <main className="match" aria-label="Match workload mockup">
      <header className="match-header">
        <Group gap={4} wrap="nowrap" className="navigation">
          <strong className="logo"><i />dotfield</strong>
          <ActionIcon size={28} radius="xl" color="#303030" aria-label="Restart mock match" onClick={startMatch}><IconRefresh size={18} /></ActionIcon>
          <ActionIcon size={28} radius="xl" color="#303030" aria-label="Home" onClick={() => setPlaying(false)}><IconHome size={18} /></ActionIcon>
        </Group>
        {enabled && <WorkloadReadout warming={warming} paused={paused} />}
        <Group gap={1} wrap="nowrap" className="session-controls">
          <span className="mock-icon" aria-hidden="true"><IconListDetails size={18} /></span>
          <ActionIcon size={28} radius="xl" color="#303030" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused(!paused)}>
            {paused ? <IconPlayerPlay size={18} /> : <IconPlayerPause size={18} />}
          </ActionIcon>
        </Group>
      </header>
      <div className="field-wrap"><Battlefield /></div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <MantineProvider theme={theme}>
    <MatchWorkloadMockup />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
