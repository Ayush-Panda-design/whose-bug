export interface Policies {
  readonly mainPage: string;
  readonly vaultWorker: string;
  readonly sandboxWorker: string;
  readonly bridge: string;
}
export function documentedPolicies(text?: string): Policies;
export function forLocalSites(policy: string): string;
