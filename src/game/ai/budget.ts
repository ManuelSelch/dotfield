export interface DecisionOptions {
  /** Wall-clock budget for one decision. Omitted or non-finite means unlimited. */
  readonly budgetMs?: number;
  /** Injectable clock for deterministic tests; defaults to `performance.now`. */
  readonly now?: () => number;
}

export interface DecisionBudget {
  readonly expired: () => boolean;
}

export interface DecisionWindow extends DecisionBudget {
  /** Spend at most this fraction of the remaining time; unused time stays available. */
  readonly portion: (fraction: number) => DecisionWindow;
  /** Any exhausted phase in this decision, even if the overall deadline remains. */
  readonly truncated: () => boolean;
}

/** Child windows reserve time for later phases without extending the decision's
 * deadline. Forecasts are not preempted, so one running forecast can overrun it. */
export function createBudget(options?: DecisionOptions): DecisionWindow {
  const budgetMs = options?.budgetMs;
  const bounded = budgetMs !== undefined && Number.isFinite(budgetMs);
  const now = options?.now ?? (() => performance.now());
  let truncated = false;
  const window = (deadline: number): DecisionWindow => ({
    expired: () => {
      const expired = bounded && now() >= deadline;
      truncated ||= expired;
      return expired;
    },
    portion: (fraction) => {
      if (!bounded) return window(Infinity);
      const start = now();
      return window(
        Math.min(
          deadline,
          start + Math.max(0, deadline - start) * Math.max(0, Math.min(1, fraction)),
        ),
      );
    },
    truncated: () => truncated,
  });
  return window(bounded ? now() + Math.max(0, budgetMs) : Infinity);
}
