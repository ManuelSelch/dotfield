export interface SupplyRoute {
  readonly sourceId: string;
  readonly targetId: string;
  readonly owner: string;
  readonly status: 'active' | 'manual' | 'lost' | 'blocked';
  readonly nextDispatchMs: number;
}
