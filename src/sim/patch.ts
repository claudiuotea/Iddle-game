/**
 * Changes one number of a content copy, for trying values from the command line (--set, --sweep).
 */
import type { Content } from "../content";

/**
 * A copy of the content with one number replaced. The path uses ids inside lists that have them and the index
 * elsewhere: "eras.garage.goal.cost", "eras.garage.lines.motorbike.basePay", "eras.garage.shop.proWrench.cost",
 * "deposit.capLevels.1.cost". An unknown path, or one that doesn't lead to a number, throws.
 */
export function patchContent(content: Content, path: string, value: number): Content {
  if (!Number.isFinite(value)) throw new Error(`"${path}": the value must be a number`);
  const copy = structuredClone(content);
  const keys = path.split(".");
  const last = keys.pop()!;
  let node: unknown = copy;
  for (const key of keys) node = child(node, key, path);
  if (typeof child(node, last, path) !== "number") throw new Error(`content path "${path}" is not a number`);
  (node as Record<string, number>)[last] = value;
  return copy;
}

function child(node: unknown, key: string, path: string): unknown {
  if (Array.isArray(node)) {
    const byId = node.find((item) => typeof item === "object" && item !== null && item.id === key);
    if (byId !== undefined) return byId;
  }
  const exists = Array.isArray(node) ? /^\d+$/.test(key) && Number(key) < node.length : typeof node === "object" && node !== null && Object.hasOwn(node, key);
  if (!exists) throw new Error(`unknown content path "${path}" (at "${key}")`);
  return (node as Record<string, unknown>)[key];
}

/** Parses "path=value". */
export function parseAssignment(text: string): { path: string; value: string } {
  const at = text.indexOf("=");
  if (at < 1 || at === text.length - 1) throw new Error(`expected path=value, got "${text}"`);
  return { path: text.slice(0, at), value: text.slice(at + 1) };
}
