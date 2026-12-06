import { ActionIcon, Button, Paper } from '@mantine/core';
import {
  IconBuildingFactory2,
  IconBuildingFortress,
  IconCheck,
  IconHome,
  IconListDetails,
  IconPlane,
  IconPlayerPause,
  IconPlayerPlay,
  IconRefresh,
  IconRoute,
  IconShield,
  IconTargetArrow,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import {
  legalRoute,
  opening,
  RESERVE,
  roles,
  type City,
  type Role,
  type SupplyRoute,
} from './model';

const roleIcons = {
  production: IconBuildingFactory2,
  defender: IconShield,
  airfield: IconPlane,
  watchtower: IconBuildingFortress,
  artillery: IconTargetArrow,
};
const initialState = new URLSearchParams(location.search).get('state');

function CityRoles({
  city,
  disabled,
  convert,
  fly,
  routeAction,
}: {
  city: City;
  disabled: boolean;
  convert: (role: Role) => void;
  fly: () => void;
  routeAction: React.ReactNode;
}) {
  return (
    <section className="roles" aria-label="Selected city roles">
      {roles.map(({ type, label, cost }) => {
        const Icon = roleIcons[type];
        return (
          <Button
            key={type}
            variant={city.role === type ? 'filled' : 'default'}
            aria-label={
              city.role === type
                ? type === 'airfield'
                  ? 'Fly from Airfield'
                  : `${label}, current role`
                : `Build ${label} for ${cost} troops`
            }
            aria-pressed={city.role === type}
            disabled={
              disabled ||
              (city.role === type ? type !== 'airfield' || city.units < 2 : city.units <= cost)
            }
            onClick={() => (city.role === type && type === 'airfield' ? fly() : convert(type))}
          >
            <span className="role-content">
              <Icon size={22} />
              <small>
                {city.role === type ? (
                  city.role === 'airfield' ? (
                    'Fly'
                  ) : (
                    <IconCheck size={12} />
                  )
                ) : (
                  cost
                )}
              </small>
            </span>
          </Button>
        );
      })}
      {routeAction}
    </section>
  );
}

function Battlefield({
  cities,
  selected,
  routes,
  targeting,
  onCity,
  onOutside,
  onManual,
}: {
  cities: City[];
  selected: number | null;
  routes: SupplyRoute[];
  targeting: boolean;
  onCity: (id: number) => void;
  onOutside: () => void;
  onManual: (from: number, to: number) => void;
}) {
  const gesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  return (
    <div
      className={`battlefield ${targeting ? 'targeting' : ''}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onOutside();
      }}
    >
      <svg viewBox="0 0 360 480" className="map-art" aria-hidden="true">
        {cities.map((city) => (
          <rect
            key={city.id}
            x={city.x - 45}
            y={city.id <= 4 ? 0 : city.y - (city.id > 16 ? 53 : 40)}
            width="90"
            height={city.id > 16 ? 141 : 80}
            fill={
              city.owner === 'player' ? '#e2ece1' : city.owner === 'enemy' ? '#eee1d5' : '#e9edde'
            }
            stroke="#d3dccd"
            strokeWidth="0.7"
          />
        ))}
        <path
          d="M0 232 Q80 223 160 235 T360 234 L360 260 Q230 248 160 258 T0 255Z"
          fill="#bfd7da"
        />
        {[45, 315].map((x) => (
          <g key={x}>
            <path
              d={`M${x - 17} 226 L${x - 17} 263 M${x + 17} 226 L${x + 17} 263`}
              stroke="#a9b5a2"
              strokeWidth="3"
            />
            <path d={`M${x} 226 L${x} 263`} stroke="#e1dcc5" strokeWidth="30" />
          </g>
        ))}
        <circle
          cx="225"
          cy="208"
          r="24"
          fill="none"
          stroke="#b08c44"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        {routes.map((route) => {
          const a = cities.find((c) => c.id === route.source)!,
            b = cities.find((c) => c.id === route.target)!;
          const distance = Math.hypot(b.x - a.x, b.y - a.y),
            dx = (b.x - a.x) / distance,
            dy = (b.y - a.y) / distance;
          return (
            <g key={a.id} opacity={selected === a.id || route.status === 'active' ? 1 : 0.4}>
              <path
                d={`M${a.x + dx * 23} ${a.y + dy * 23} L${b.x - dx * 24} ${b.y - dy * 24}`}
                stroke={selected === a.id ? '#467da8' : '#83988b'}
                strokeWidth={selected === a.id ? 1.2 : 0.8}
                strokeDasharray={route.status === 'active' ? '5 4' : '2 6'}
                fill="none"
              />
              <path
                d="M-5 -3 0 0 -5 3"
                transform={`translate(${b.x - dx * 24} ${b.y - dy * 24}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
                fill="none"
                stroke={selected === a.id ? '#467da8' : '#83988b'}
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {route.status === 'active' && (
                <circle
                  className="supply-dot"
                  cx={(a.x + b.x) / 2}
                  cy={(a.y + b.y) / 2}
                  r="1.6"
                  fill={selected === a.id ? '#467da8' : '#83988b'}
                />
              )}
            </g>
          );
        })}
      </svg>
      {cities.map((city) => {
        const Icon = roleIcons[city.role];
        return (
          <button
            key={city.id}
            data-city={city.id}
            className={`city ${city.owner} ${selected === city.id ? 'selected' : ''} ${targeting && city.owner === 'player' && selected !== city.id ? 'destination' : ''}`}
            style={{ left: `${city.x / 3.6}%`, top: `${city.y / 4.8}%` }}
            aria-label={`City ${city.id}, ${city.owner === 'player' ? 'your' : city.owner} ${city.role}, ${city.units} troops`}
            aria-pressed={selected === city.id}
            onPointerDown={(event) => {
              gesture.current = { id: city.id, x: event.clientX, y: event.clientY, moved: false };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (
                gesture.current &&
                Math.hypot(event.clientX - gesture.current.x, event.clientY - gesture.current.y) > 8
              )
                gesture.current.moved = true;
            }}
            onPointerUp={(event) => {
              const g = gesture.current;
              gesture.current = null;
              if (g?.moved) {
                const element = document
                  .elementFromPoint(event.clientX, event.clientY)
                  ?.closest('[data-city]');
                if (element && !targeting)
                  onManual(g.id, Number(element.getAttribute('data-city')));
                event.currentTarget.dataset.suppressClick = 'true';
              }
            }}
            onPointerCancel={() => {
              gesture.current = null;
            }}
            onClick={(event) => {
              if (event.currentTarget.dataset.suppressClick) {
                delete event.currentTarget.dataset.suppressClick;
                return;
              }
              onCity(city.id);
            }}
          >
            <span className="city-number">{city.id}</span>
            <span className="garrison">{city.units}</span>
            {city.role !== 'production' && (
              <Icon className="map-role" size={14} aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function App() {
  const [cities, setCities] = useState(() =>
    opening().map((city) =>
      initialState === 'lost' && city.id === 13 ? { ...city, owner: 'enemy' as const } : city,
    ),
  );
  const [selected, setSelected] = useState<number | null>(
    initialState === 'airfield' ? 18 : initialState === 'empty' ? null : 17,
  );
  const [routes, setRoutes] = useState<SupplyRoute[]>(
    initialState === 'active' || initialState === 'suspended' || initialState === 'lost'
      ? [
          {
            source: 17,
            target: 13,
            status:
              initialState === 'active' ? 'active' : initialState === 'lost' ? 'lost' : 'manual',
          },
        ]
      : [],
  );
  const [mode, setMode] = useState<'route' | 'fly' | null>(
    initialState === 'targeting' ? 'route' : null,
  );
  const [paused, setPaused] = useState(false);
  const [dashboard, setDashboard] = useState(false);
  const [message, setMessage] = useState('');
  const city = cities.find(
    (candidate) => candidate.id === selected && candidate.owner === 'player',
  );
  const route = routes.find((candidate) => candidate.source === selected);

  // Illustrative production and instantaneous delivery, not real travel or combat.
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setCities((current) => {
        const next = current.map((c) => ({
          ...c,
          units:
            c.owner !== 'neutral' && c.role === 'production' ? Math.min(50, c.units + 1) : c.units,
        }));
        for (const r of routes) {
          const source = next.find((c) => c.id === r.source)!,
            target = next.find((c) => c.id === r.target)!;
          if (r.status !== 'active' || !legalRoute(source, target)) continue;
          const amount = Math.min(5, Math.max(0, source.units - RESERVE));
          source.units -= amount;
          target.units += amount;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [paused, routes]);

  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMode(null);
        setMessage('');
      }
    };
    document.addEventListener('keydown', cancel);
    return () => document.removeEventListener('keydown', cancel);
  }, []);

  function choose(id: number) {
    if (paused) return;
    const target = cities.find((c) => c.id === id)!;
    if (mode === 'route' && city) {
      if (!legalRoute(city, target)) {
        setMessage(
          target.owner !== 'player'
            ? 'Choose a friendly city.'
            : target.id === city.id
              ? 'Choose another city.'
              : 'Use a bridge city to cross the river.',
        );
        return;
      }
      if (routes.some((r) => r.source === target.id && r.target === city.id)) {
        setMessage('This would send troops back to the source.');
        return;
      }
      setRoutes((current) => [
        ...current.filter((r) => r.source !== city.id),
        { source: city.id, target: id, status: 'active' },
      ]);
      setMode(null);
      setMessage('');
      return;
    }
    if (mode === 'fly' && city && id !== city.id) {
      setCities((current) => current.map((c) => (c.id === city.id ? { ...c, units: 1 } : c)));
      setMode(null);
      setMessage(`Flight to city ${id} dispatched. Illustrative only.`);
      return;
    }
    setSelected(target.owner === 'player' ? id : null);
    setMode(null);
    setMessage('');
  }
  function manual(from: number, to: number) {
    const source = cities.find((c) => c.id === from)!,
      target = cities.find((c) => c.id === to)!;
    if (paused || source.owner !== 'player' || from === to || source.units < 2) return;
    if (
      source.y < 240 !== target.y < 240 &&
      ![
        [9, 13],
        [13, 9],
        [12, 16],
        [16, 12],
      ].some(([a, b]) => a === from && b === to)
    ) {
      setMessage('Stage at a bridge city to cross.');
      return;
    }
    setRoutes((current) =>
      current.map((r) => (r.source === from ? { ...r, status: 'manual' } : r)),
    );
    setCities((current) =>
      current.map((c) =>
        c.id === from
          ? { ...c, units: 1 }
          : c.id === to && c.owner === 'player'
            ? { ...c, units: c.units + source.units - 1 }
            : c,
      ),
    );
    setSelected(from);
    setMessage('Manual order sent. Supply route paused.');
  }
  function reset() {
    setCities(opening());
    setRoutes([]);
    setSelected(17);
    setMode(null);
    setPaused(false);
    setMessage('');
  }
  return (
    <main className="mock-shell">
      <header className="topbar">
        <div className="navigation">
          <ActionIcon
            variant="filled"
            color="dark"
            size={44}
            radius="xl"
            aria-label="Reset mockup"
            onClick={reset}
          >
            <IconRefresh size={19} />
          </ActionIcon>
          <ActionIcon
            variant="filled"
            color="dark"
            size={44}
            radius="xl"
            aria-label="Clear city selection"
            onClick={() => {
              setSelected(null);
              setMode(null);
            }}
          >
            <IconHome size={19} />
          </ActionIcon>
        </div>
        <span className="mock-label">MOCKUP</span>
        <div className="navigation">
          <ActionIcon
            variant="filled"
            color="dark"
            size={44}
            radius="xl"
            aria-label="Toggle enemy plans"
            aria-expanded={dashboard}
            onClick={() => setDashboard((value) => !value)}
          >
            <IconListDetails size={19} />
          </ActionIcon>
          <ActionIcon
            variant="filled"
            size={44}
            radius="xl"
            aria-label={paused ? 'Resume' : 'Pause'}
            onClick={() => {
              setPaused((value) => !value);
              setMode(null);
            }}
          >
            {paused ? <IconPlayerPlay size={19} /> : <IconPlayerPause size={19} />}
          </ActionIcon>
        </div>
      </header>
      <section className="relay-score" aria-label="Relay scoreboard">
        <div>
          <span>You</span>
          <strong>
            22<small>/180</small>
          </strong>
          <div className="score-track">
            <i style={{ width: '12%' }} />
          </div>
        </div>
        <div className="enemy-score">
          <span>Enemy</span>
          <strong>
            38<small>/180</small>
          </strong>
          <div className="score-track">
            <i style={{ width: '21%' }} />
          </div>
        </div>
      </section>
      <div className="field-wrap">
        <Battlefield
          cities={cities}
          selected={selected}
          routes={routes}
          targeting={!!mode && !paused}
          onCity={choose}
          onOutside={() => {
            setSelected(null);
            setMode(null);
          }}
          onManual={manual}
        />
        {dashboard && (
          <Paper className="plan-panel" withBorder p="md" radius="md">
            <div className="plan-heading">
              <strong>Enemy plans</strong>
              <ActionIcon
                size={44}
                variant="subtle"
                aria-label="Close enemy plans"
                onClick={() => setDashboard(false)}
              >
                <IconX size={19} />
              </ActionIcon>
            </div>
            <span className="plan-phase">Preparing</span>
            <p>Capture eastern bridge</p>
            <div className="plan-cities">Cities 2, 4 and 8</div>
            <hr />
            <span className="plan-phase">Counterattack</span>
            <p>Watching western flank</p>
            <small>Illustrative intent, not running AI</small>
          </Paper>
        )}
        {paused && (
          <div className="paused">
            <strong>Paused</strong>
            <Button onClick={() => setPaused(false)}>Resume</Button>
          </div>
        )}
      </div>
      <div className="city-strip">
        {city && !paused ? (
          mode ? (
            <div className="target-strip">
              <IconRoute size={22} />
              <span>
                {message || (mode === 'route' ? 'Tap a friendly city' : 'Tap a flight target')}
              </span>
              <ActionIcon
                size={44}
                variant="default"
                aria-label="Cancel targeting"
                onClick={() => {
                  setMode(null);
                  setMessage('');
                }}
              >
                <IconX size={20} />
              </ActionIcon>
            </div>
          ) : (
            <CityRoles
              city={city}
              disabled={false}
              fly={() => setMode('fly')}
              routeAction={
                <ActionIcon
                  className="route-toggle"
                  size={44}
                  variant={route ? 'light' : 'default'}
                  aria-label={route ? 'Remove supply route' : 'Create supply route'}
                  onClick={() => {
                    if (route) setRoutes((current) => current.filter((r) => r.source !== city.id));
                    else setMode('route');
                    setMessage('');
                  }}
                >
                  <span className="route-symbol" aria-hidden="true">
                    <IconRoute size={22} />
                    {route && <IconTrash className="route-trash-badge" size={12} />}
                  </span>
                  {route && route.status !== 'active' && (
                    <small>
                      <IconPlayerPause size={9} />
                    </small>
                  )}
                </ActionIcon>
              }
              convert={(role) => {
                const cost = roles.find((r) => r.type === role)!.cost;
                setCities((current) =>
                  current.map((c) =>
                    c.id === city.id ? { ...c, role, units: c.units - cost } : c,
                  ),
                );
              }}
            />
          )
        ) : (
          <span className="empty-strip">
            {paused ? 'Resume to manage cities' : 'Tap a city to manage'}
          </span>
        )}
      </div>
      <span className="sr-only" role="status">
        {message}
      </span>
    </main>
  );
}
