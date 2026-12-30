import { expect, type Page } from "@playwright/test";

/** What the harness can do. See harness.js. */
export interface CaseOptions {
  readonly links?: Readonly<Record<string, string>>;
  /** One answer for all, "ask" to answer from the test, "none" for no hook, or one per host. */
  readonly consent?: string | Readonly<Record<string, string>>;
  readonly refuse?: readonly string[];
  readonly keepOnlyBound?: boolean;
  readonly refusePopups?: boolean;
  readonly ui?: boolean;
  readonly text?: string;
}
export interface CaseState {
  readonly done: boolean;
  readonly text: string | null;
  readonly error: string | null;
  readonly consents: readonly { kind: string; peerOrigin: string; peerLabel: string; requestText: string }[];
  readonly linksAsked: readonly string[];
  readonly executed: readonly { name: string; base: string; effect: string }[];
  readonly receipts: readonly { action: string; status: string; result?: unknown; error?: string }[];
  readonly prompts: number;
  readonly ms: number | null;
  readonly tools: readonly string[];
  readonly notes: readonly string[];
  readonly violations: readonly string[];
}
interface Harness {
  begin(options: CaseOptions): Promise<void>;
  showChat(): Promise<void>;
  read(): CaseState;
  answer(decision: string): void;
  engineMembers(): string[];
  streamMembers(): string[];
}
declare global {
  // Set by harness.js in the test page.
  var harness: Harness;
}

export async function open(page: Page, origin: string): Promise<void> {
  await page.goto(origin);
  await expect.poll(() => page.evaluate(() => typeof harness)).toBe("object");
}
export const begin = (page: Page, options: CaseOptions = {}): Promise<void> => page.evaluate((given) => harness.begin(given), options);
export const read = (page: Page): Promise<CaseState> => page.evaluate(() => harness.read());

/** Waits for the turn to end, then returns everything that happened. */
export async function finish(page: Page, timeout = 10_000): Promise<CaseState> {
  await expect.poll(async () => (await read(page)).done, { timeout }).toBe(true);
  return read(page);
}
export async function run(page: Page, options: CaseOptions = {}, timeout?: number): Promise<CaseState> {
  await begin(page, options);
  return finish(page, timeout);
}
