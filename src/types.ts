export interface Advisory {
  link: string;
  title?: string;
  fixed_versions: Record<string, string>;
  mitigation?: string;
}
export interface Finding {
  cve: string;
  priority: string;
  vendor: Advisory[];
  cvss: number | null;
  epss: number | null;
  epss_percentile: number | null;
  kev: boolean | null;
  kev_added?: string;
  ransomware?: string;
  published?: string;
  status: string;
  vector?: string;
  description?: string;
  score_source?: string;
}
export interface Device {
  timestamp: number;
  productversion?: string;
  buildnumber?: number;
  smallfixnumber?: number;
  cpu?: number;
  memory?: number;
  ram?: number;
  uptime?: number;
  volumes: { name: string; total: number; used: number; free: number }[];
  containers?: {
    name: string;
    state: string;
    cpu?: string;
    memory?: string;
    uptime?: string;
  }[];
  packages: [string, string][];
  sockets: [string, number][];
  read: string[];
}
export interface Snapshot {
  device: Device | null;
  report: {
    generated: string;
    cves: Finding[];
    advisories: Advisory[];
    warnings: string[];
    branch: string;
  } | null;
  branch: string;
  interval: number;
  errors: string[];
}
export type Rule = Record<"service" | "proto" | "inside" | "outside", string>;
declare global {
  interface Window {
    __sample?: Snapshot;
  }
}
