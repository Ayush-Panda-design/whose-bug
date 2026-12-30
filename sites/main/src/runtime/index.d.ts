/**
 * The parts of the official runtime that this site uses. The build copies the runtime itself
 * to this place, unchanged, from vendor/. docs/REQUIREMENTS.md, section 3, has the behaviour.
 */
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

export interface AgentSpec {
  name: string;
  tools?: unknown[];
}

export interface AgentNetwork {
  readonly linkSlots: ReadonlySet<string>;
  findFrontMan(): string;
  getAgentSpec(name: string): AgentSpec | null;
}

export interface ConsentInfo {
  readonly kind: string;
  /** A host such as `desk.example`, not an origin. */
  readonly peerOrigin: string;
  readonly peerLabel: string;
  readonly requestText: string;
}

export class Engine {
  constructor(options: { readonly originUrl: string });
  onConsent: ((info: ConsentInfo) => Promise<string>) | null;
  onLinkRequired: ((info: { readonly reference: string }) => Promise<string | null>) | null;
  readonly top: { readonly network: AgentNetwork };
  readonly mockLLM: boolean;
  readonly byokKey: string | null | undefined;
  loadTop(): Promise<unknown>;
  runTurn(text: string): Promise<{ readonly text: string }>;
}

export function boot(root: string, options: { readonly originUrl: string; readonly sandboxWorkerUrl: string }): Promise<{ readonly engine: Engine }>;
