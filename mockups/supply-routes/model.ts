export type Role = 'production' | 'defender' | 'airfield' | 'watchtower' | 'artillery';
export interface City {
  id: number;
  x: number;
  y: number;
  owner: 'player' | 'enemy' | 'neutral';
  units: number;
  role: Role;
}
export interface SupplyRoute {
  source: number;
  target: number;
  status: 'active' | 'manual' | 'lost';
}
export const RESERVE = 10;
export const roles: { type: Role; label: string; cost: number }[] = [
  { type: 'production', label: 'Production', cost: 10 },
  { type: 'defender', label: 'Defender', cost: 20 },
  { type: 'airfield', label: 'Airfield', cost: 30 },
  { type: 'watchtower', label: 'Watchtower', cost: 30 },
  { type: 'artillery', label: 'Artillery', cost: 40 },
];
export function opening(): City[] {
  const rows = [48, 128, 208, 286, 392];
  return rows.flatMap((y, row) =>
    [45, 135, 225, 315].map((x, col) => ({
      id: row * 4 + col + 1,
      x,
      y,
      owner: row >= 3 ? 'player' : row === 0 || (row === 2 && col === 0) ? 'enemy' : 'neutral',
      units: [28, 12, 19, 34, 8, 11, 9, 12, 31, 10, 8, 18, 24, 21, 17, 26, 34, 46, 22, 32][
        row * 4 + col
      ],
      role: row === 4 && col === 1 ? 'airfield' : 'production',
    })),
  );
}
export function legalRoute(a: City, b: City): boolean {
  if (a.id === b.id || a.owner !== 'player' || b.owner !== 'player') return false;
  return (
    a.y < 240 === b.y < 240 ||
    (a.id === 9 && b.id === 13) ||
    (a.id === 12 && b.id === 16) ||
    (a.id === 13 && b.id === 9) ||
    (a.id === 16 && b.id === 12)
  );
}
