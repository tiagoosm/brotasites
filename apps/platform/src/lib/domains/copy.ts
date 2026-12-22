// The states of a domain a client connected before E59 (E25), as the database keeps them.

export type DomainStatus = "pending" | "verifying" | "active" | "failed" | "removed";
export type DomainFailure = "dns_missing" | "timeout" | "refused" | "conflict";
