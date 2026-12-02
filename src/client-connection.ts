import type { Config } from "./config";

/** One origin for the client API, list entries and chart download URLs. */
export function clientApiBaseUrl(config: Config, host: string | undefined, publicGateway: boolean): string {
  if (config.publicBaseUrl) return config.publicBaseUrl;
  const origin = new URL(`https://${host || "localhost"}`);
  // The loopback HTTP admin listener is not a client HTTPS endpoint.
  if (!publicGateway) origin.port = String(config.port);
  return origin.origin;
}

export function clientConnection(config: Config, host: string | undefined, publicGateway: boolean) {
  const apiUrl = clientApiBaseUrl(config, host, publicGateway);
  const hostname = new URL(apiUrl).hostname.toLowerCase();
  return {
    apiUrl,
    source: config.publicBaseUrl ? "configured" : "request",
    localOnly: hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "[::1]" || /^127\./.test(hostname),
    requiresDnsOverride: hostname === "phira.5wyxi.com",
  };
}
