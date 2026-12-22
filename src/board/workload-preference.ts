const WORKLOAD_PREFERENCE_KEY = 'dotfield.workload-enabled.v1';

export function readWorkloadPreference(): boolean {
  try {
    return window.localStorage.getItem(WORKLOAD_PREFERENCE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeWorkloadPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(WORKLOAD_PREFERENCE_KEY, enabled ? '1' : '0');
  } catch {
    // The preference still applies for this visit if storage is unavailable.
  }
}
