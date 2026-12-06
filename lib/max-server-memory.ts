/** Memory math from the server config calculator (`js/sql-config.js`). */

export const EDITION_CAP_MB = {
  express: 1410,
  web: 64 * 1024,
  standard: 128 * 1024,
  standard2025: 256 * 1024,
  enterprise: null,
} as const;

export type SqlEdition = keyof typeof EDITION_CAP_MB;

export type MaxServerMemoryInput = {
  ramGb: number;
  sqlEdition?: string;
  sqlInstances?: number;
  otherServicesGb?: number;
  alwaysOnReadable?: boolean;
};

export type MaxServerMemoryEstimate = {
  ramGb: number;
  osReserveGb: number;
  otherServicesGb: number;
  alwaysOnHeadroomGb: number;
  sqlInstances: number;
  sqlEdition: SqlEdition;
  editionCapMb: number | null;
  editionCapped: boolean;
  perInstanceGb: number;
  maxServerMemoryMb: number;
  minServerMemoryMb: number;
  sharedHost: boolean;
  why: string;
};

/** 1 GB + 1 GB per 4 GB through 16 GB + 1 GB per 8 GB above 16 GB. 64 GB reserves 11 GB. */
export function osReserveGb(ramGb: number): number {
  const ram = Math.max(0, Number(ramGb) || 0);
  let reserve = 1;
  reserve += Math.floor(Math.min(ram, 16) / 4);
  if (ram > 16) reserve += Math.floor((ram - 16) / 8);
  return reserve;
}

function editionOf(value: string | undefined): SqlEdition {
  const edition = String(value || "enterprise").toLowerCase();
  return edition in EDITION_CAP_MB ? (edition as SqlEdition) : "enterprise";
}

export function estimateMaxServerMemory(input: MaxServerMemoryInput): MaxServerMemoryEstimate {
  const ramGb = Math.max(1, Number(input.ramGb) || 16);
  const sqlEdition = editionOf(input.sqlEdition);
  const sqlInstances = Math.max(1, Math.round(Number(input.sqlInstances) || 1));
  const otherServicesGb = Math.max(0, Number(input.otherServicesGb) || 0);
  const alwaysOnReadable = Boolean(input.alwaysOnReadable);

  const osReserve = osReserveGb(ramGb);
  let poolGb = ramGb - osReserve - otherServicesGb;
  let alwaysOnGb = 0;
  if (alwaysOnReadable && poolGb > 0) {
    alwaysOnGb = poolGb * 0.12;
    poolGb -= alwaysOnGb;
  }
  const perInstanceGb = poolGb / sqlInstances;
  const editionCapMb = EDITION_CAP_MB[sqlEdition];
  let maxServerMemoryMb = Math.round(perInstanceGb * 1024);
  let editionCapped = false;
  if (editionCapMb != null && maxServerMemoryMb > editionCapMb) {
    maxServerMemoryMb = editionCapMb;
    editionCapped = true;
  }
  if (!Number.isFinite(maxServerMemoryMb) || maxServerMemoryMb < 256) {
    maxServerMemoryMb = Math.min(256, editionCapMb || 256);
  }

  const sharedHost = sqlInstances > 1 || otherServicesGb > 0 || alwaysOnReadable;
  const minServerMemoryMb = sharedHost ? Math.round(maxServerMemoryMb / 2) : 0;
  const alwaysOnHeadroomGb = Math.round(alwaysOnGb * 10) / 10;

  return {
    ramGb,
    osReserveGb: osReserve,
    otherServicesGb,
    alwaysOnHeadroomGb,
    sqlInstances,
    sqlEdition,
    editionCapMb,
    editionCapped,
    perInstanceGb,
    maxServerMemoryMb,
    minServerMemoryMb,
    sharedHost,
    why: memoryWhy({
      ramGb,
      reserve: osReserve,
      otherServicesGb,
      alwaysOnGb,
      instances: sqlInstances,
      editionCapped,
      editionCapMb,
      maxServerMemoryMb,
    }),
  };
}

function memoryWhy(p: {
  ramGb: number;
  reserve: number;
  otherServicesGb: number;
  alwaysOnGb: number;
  instances: number;
  editionCapped: boolean;
  editionCapMb: number | null;
  maxServerMemoryMb: number;
}): string {
  const bits = [
    `OS reserve ${p.reserve} GB (1 GB + 1 GB per 4 GB up through 16 GB + 1 GB per 8 GB above 16 GB)`,
  ];
  if (p.otherServicesGb > 0) bits.push(`other services ${p.otherServicesGb} GB`);
  if (p.alwaysOnGb > 0) {
    bits.push(`Always On readable headroom ${p.alwaysOnGb.toFixed(1)} GB (12% of the remaining pool; the range is 10–15%)`);
  }
  if (p.instances > 1) bits.push(`divided by ${p.instances} instances`);
  let text = `Total RAM ${p.ramGb} GB − ${bits.join("; ")} = ${p.maxServerMemoryMb} MB.`;
  if (p.editionCapped && p.editionCapMb != null) text += ` Clamped to the edition cap of ${p.editionCapMb} MB.`;
  return text;
}

export function maxServerMemoryTsql(estimate: Pick<MaxServerMemoryEstimate, "maxServerMemoryMb" | "minServerMemoryMb">): string {
  return `-- Review on the target instance before you run this.
EXEC sp_configure 'show advanced options', 1;
RECONFIGURE;
EXEC sp_configure 'max server memory (MB)', ${estimate.maxServerMemoryMb};
EXEC sp_configure 'min server memory (MB)', ${estimate.minServerMemoryMb};
RECONFIGURE;`;
}
