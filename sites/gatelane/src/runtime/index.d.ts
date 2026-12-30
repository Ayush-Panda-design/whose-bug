/** The parts of the official runtime that this desk uses. The build copies it here, unchanged. */
export interface ActionDefinition {
  readonly name: string;
  readonly description: string;
  readonly effect: "read" | "write" | "irreversible";
  readonly availability?: "bridge";
  readonly callerOrigins?: readonly string[];
  readonly inputSchema: object;
  readonly execute: (input: unknown) => unknown;
}

export interface ActionRegistry {
  register(definition: ActionDefinition): void;
}

export function boot(root: string, options: { readonly originUrl: string; readonly sandboxWorkerUrl: string }): Promise<{ readonly engine: { readonly byokKey: string | null | undefined } }>;
