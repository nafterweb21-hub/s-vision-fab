// Work order numbers are derived from the sales order number, which can contain "/"
// (e.g. WO-SO/26/0017-001). They must be encoded as a single path segment in URLs
// and decoded when read back from route params.

const BASE = "/dashboard/production/work-order";

/** URL of a work order page, e.g. workOrderHref(no, "/routing"). */
export function workOrderHref(workOrderNo: string, subPath = ""): string {
  return `${BASE}/${encodeURIComponent(workOrderNo)}${subPath}`;
}

/** Decode a dynamic route param; safe if Next already decoded it. */
export function decodeRouteParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
