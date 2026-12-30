/**
 * The parts of the official runtime that this site uses. The build copies the runtime itself
 * to this place, unchanged, from vendor/. docs/REQUIREMENTS.md, section 3, has the behaviour.
 */
import type { CaseEngine } from "../investigation/controller.js";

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

export interface Engine extends CaseEngine {
  readonly byokKey: string | null | undefined;
}

export const Engine: new (options: { readonly originUrl: string }) => Engine;

export function boot(root: string, options: { readonly originUrl: string; readonly sandboxWorkerUrl: string }): Promise<{ readonly engine: Engine }>;
