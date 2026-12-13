import type { Op, Input } from "../server/contract.ts";
import type { Output } from "../server/service.ts";
export async function api<K extends Op>(
  key: K,
  input: Input<K>,
): Promise<Output<K>> {
  const res = await fetch("/api/v1/" + key, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Request failed.");
  return result;
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
