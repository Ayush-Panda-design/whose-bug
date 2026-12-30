// Reads a site's `_headers` file the way its host does. The two hosts treat a path that
// matches two rules differently, and both facts are from their own documents, read on
// 30 December 2026: Cloudflare Pages joins the values with a comma unless `! Name` removes
// the earlier one, and Netlify does not say what it does. So on Netlify, rules never overlap.

const LIMITS = { rules: 100, lineLength: 2000 };

/** What Cloudflare Pages sends without being asked. */
const CLOUDFLARE_DEFAULTS = {
  "access-control-allow-origin": "*",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
};

export function parseHeaders(text) {
  const rules = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const where = `_headers, line ${index + 1}`;
    if (line.length > LIMITS.lineLength) throw new Error(`${where}: longer than ${LIMITS.lineLength} characters`);
    if (line.trim() === "" || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      if (!line.startsWith("/")) throw new Error(`${where}: a path starts with "/"`);
      rules.push({ path: line.trim(), remove: [], set: [] });
      continue;
    }
    const rule = rules.at(-1);
    if (!rule) throw new Error(`${where}: a header before any path`);
    const removed = /^\s+!\s*([\w-]+)\s*$/.exec(line);
    const header = /^\s+([\w-]+):\s*(\S.*?)\s*$/.exec(line);
    if (removed) rule.remove.push(removed[1].toLowerCase());
    else if (header) rule.set.push([header[1].toLowerCase(), header[2]]);
    else throw new Error(`${where}: not a header`);
  }
  if (rules.length > LIMITS.rules) throw new Error(`_headers: more than ${LIMITS.rules} rules`);
  return rules;
}

function matches(pattern, pathname) {
  const source = pattern.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${source}$`).test(pathname);
}

/** The headers that `host` sends for one path, with lower-case names. */
export function headersFor(host, rules, pathname) {
  const matching = rules.filter((rule) => matches(rule.path, pathname));
  if (host === "netlify") {
    if (matching.length > 1) throw new Error(`${pathname} matches two rules: ${matching.map((rule) => rule.path).join(" and ")}`);
    return Object.fromEntries(matching.flatMap((rule) => rule.set));
  }
  if (host !== "cloudflare-pages") throw new Error(`No header rules are known for the host "${host}"`);
  const ours = {};
  for (const rule of matching) {
    for (const name of rule.remove) delete ours[name];
    for (const [name, value] of rule.set) ours[name] = name in ours ? `${ours[name]}, ${value}` : value;
  }
  return { ...CLOUDFLARE_DEFAULTS, ...ours };
}

/** The address a visitor can use for a published file, in each form that its host serves. */
export function addressesOf(file) {
  const pathname = `/${file.replaceAll("\\", "/")}`;
  if (!pathname.endsWith(".html")) return [pathname];
  const short = pathname.replace(/\.html$/, "");
  return [pathname, short.replace(/\/index$/, "/"), ...(short.endsWith("/index") ? [] : [`${short}/`])];
}
