export interface Browser {
  readonly name: string;
  readonly path: string;
}
export function findBrowser(env?: Readonly<Record<string, string | undefined>>, exists?: (path: string) => boolean): Browser;
