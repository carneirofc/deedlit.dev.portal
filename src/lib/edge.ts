export function allowsPublicEdge(): boolean {
  return process.env.PORTAL_ALLOW_PUBLIC_EDGE?.trim().toLowerCase() === "true";
}

export function arrivedViaCloudflare(requestHeaders: Headers): boolean {
  if (requestHeaders.has("cf-connecting-ip") || requestHeaders.has("cf-ray")) return true;
  return /\bcloudflare\b/i.test(requestHeaders.get("cdn-loop") ?? "");
}

export function isRefusedEdgeRequest(requestHeaders: Headers): boolean {
  return !allowsPublicEdge() && arrivedViaCloudflare(requestHeaders);
}
