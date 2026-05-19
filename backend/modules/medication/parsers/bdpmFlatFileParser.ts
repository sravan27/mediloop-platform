/**
 * ANSM BDPM tab-separated flat-file parser (manual import, no network).
 *
 * Minimal set: CIS_CIP_bdpm.txt (required), CIS_COMPO_bdpm.txt, CIS_ATC_bdpm.txt (optional).
 */

import { join } from "jsr:@std/path";
import type { NormalizedMedicationRecord } from "../types/normalizedMedication.ts";
import {
  buildNormalizedDisplayName,
  normalizeDosageForm,
  normalizeStrength,
} from "../services/medicationNormalization.ts";
import {
  BDPM_FILE_CIS,
  BDPM_FILE_CIS_ATC,
  BDPM_FILE_CIS_CIP,
  BDPM_FILE_CIS_COMPO,
  BDPM_OPTIONAL_MINIMAL,
  BDPM_REQUIRED_MINIMAL,
} from "./bdpmFlatFileNames.ts";
import { decodeBdpmFileBytes } from "./bdpmTextEncoding.ts";

export class BdpmMissingRequiredFileError extends Error {
  constructor(
    readonly fileName: string,
    readonly directory: string,
  ) {
    super(
      `Required BDPM file missing: ${fileName} in ${directory}`,
    );
    this.name = "BdpmMissingRequiredFileError";
  }
}

export type BdpmFileSet = "minimal" | "full";

export interface BdpmFlatFileParseOptions {
  fileDir: string;
  sourceVersion?: string;
  fileSet?: BdpmFileSet;
  /** Cap emitted CIP13 rows (operational sampling). */
  limit?: number;
}

export interface BdpmFlatFileParseResult {
  sourceVersion: string;
  records: NormalizedMedicationRecord[];
  filesProcessed: string[];
  warnings: string[];
  lineErrors: string[];
  /** Per-file text encodings detected or configured during read. */
  fileEncodings?: Record<string, string>;
}

interface CompoRow {
  substance: string;
  dosage: string;
  nature: string;
  elementPharma: string;
}

interface CisSpecialtyRow {
  denomination: string;
  dosageForm: string;
  route: string;
  adminStatus: string;
  commercializationState: string;
  reinforcedSurveillance: string;
}

const CONTROLLED_SUBSTANCE_RE =
  /\b(morphine|oxycodone|fentanyl|methadone|buprenorphine|codeine|tramadol)\b/i;

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function splitTsvLine(line: string): string[] {
  return line.split("\t").map((c) => c.trim());
}

function parseReimbursementRate(raw: string): number | null {
  const m = raw.match(/(\d+(?:[.,]\d+)?)\s*%?/);
  if (!m) return null;
  return Number(m[1].replace(",", "."));
}

function parsePackageFromLabel(label: string): {
  packageUnitCount: number | null;
  packageUnitType: string | null;
} {
  const m = label.match(
    /(\d+)\s+(comprim[eé]s?|g[eé]lules?|capsules?|ampoules?|ml|doses?)/i,
  );
  if (!m) return { packageUnitCount: null, packageUnitType: null };
  return {
    packageUnitCount: Number(m[1]),
    packageUnitType: m[2].toLowerCase(),
  };
}

function marketingStatusFromCip(
  adminStatus: string,
  commercialization: string,
): NormalizedMedicationRecord["marketingAuthorizationStatus"] {
  const combined = `${adminStatus} ${commercialization}`.toLowerCase();
  if (
    combined.includes("active") ||
    combined.includes("commercialis")
  ) {
    return "authorized";
  }
  if (combined.includes("suspend")) return "suspended";
  if (combined.includes("retir") || combined.includes("abrog")) {
    return "withdrawn";
  }
  return "unknown";
}

function inferPrescriptionRequired(
  cis: CisSpecialtyRow | undefined,
  substances: string[],
): boolean {
  if (inferControlled(substances)) return true;
  if (!cis) return true;
  const state = cis.commercializationState.toLowerCase();
  if (state.includes("non commercialis") || state.includes("arrêt")) {
    return true;
  }
  if (cis.reinforcedSurveillance.toLowerCase() === "oui") return true;
  if (!cis.adminStatus.toLowerCase().includes("autorisation active")) {
    return true;
  }
  return true;
}

function inferControlled(substances: string[]): boolean {
  return substances.some((s) => CONTROLLED_SUBSTANCE_RE.test(s));
}

async function readBdpmFile(
  dir: string,
  name: string,
  warnings: string[],
  fileEncodings: Record<string, string>,
): Promise<string> {
  const bytes = await Deno.readFile(join(dir, name));
  const decoded = decodeBdpmFileBytes(bytes, name);
  fileEncodings[name] = decoded.encoding;
  for (const w of decoded.warnings) warnings.push(w);
  return stripBom(decoded.text);
}

function parseCisCipFile(
  content: string,
  lineErrors: string[],
): Map<string, { row: string[]; lineNo: number }> {
  const byCip13 = new Map<string, { row: string[]; lineNo: number }>();
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const cols = splitTsvLine(lines[i]);
    if (cols.length < 7) {
      lineErrors.push(`CIS_CIP_bdpm.txt:${lineNo}: expected >= 7 columns`);
      continue;
    }
    const cip13 = cols[6];
    if (!/^\d{13}$/.test(cip13)) {
      lineErrors.push(
        `CIS_CIP_bdpm.txt:${lineNo}: invalid CIP13 "${cip13}"`,
      );
      continue;
    }
    byCip13.set(cip13, { row: cols, lineNo });
  }
  return byCip13;
}

function parseCisCompoFile(content: string): Map<string, CompoRow[]> {
  const byCis = new Map<string, CompoRow[]>();
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  for (const line of lines) {
    const cols = splitTsvLine(line);
    if (cols.length < 7) continue;
    const cis = cols[0];
    const row: CompoRow = {
      elementPharma: cols[1],
      substance: cols[3],
      dosage: cols[4],
      nature: cols[6]?.toUpperCase() ?? "",
    };
    if (row.nature !== "SA" && row.nature !== "FT") continue;
    const list = byCis.get(cis) ?? [];
    list.push(row);
    byCis.set(cis, list);
  }
  return byCis;
}

function parseCisAtcFile(content: string): Map<string, string> {
  const byCis = new Map<string, string>();
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  for (const line of lines) {
    const cols = splitTsvLine(line);
    if (cols.length < 2) continue;
    const cis = cols[0];
    const atc = cols[1].toUpperCase();
    if (/^[A-Z]\d{2}[A-Z]{2}\d{2}$/.test(atc)) {
      byCis.set(cis, atc);
    }
  }
  return byCis;
}

function parseCisFile(content: string): Map<string, CisSpecialtyRow> {
  const byCis = new Map<string, CisSpecialtyRow>();
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  for (const line of lines) {
    const cols = splitTsvLine(line);
    if (cols.length < 7) continue;
    byCis.set(cols[0], {
      denomination: cols[1],
      dosageForm: cols[2],
      route: cols[3],
      adminStatus: cols[4],
      commercializationState: cols[6],
      reinforcedSurveillance: cols[11] ?? "Non",
    });
  }
  return byCis;
}

function aggregateCompo(rows: CompoRow[]): {
  activeSubstance: string | null;
  strength: string | null;
  dosageForm: string | null;
} {
  const sa = rows.filter((r) => r.nature === "SA");
  const substances = sa.map((r) => r.substance).filter(Boolean);
  const dosages = sa.map((r) => r.dosage).filter(Boolean);
  return {
    activeSubstance: substances.length ? substances.join(" + ") : null,
    strength: dosages.length ? dosages.join(" / ") : null,
    dosageForm: sa[0]?.elementPharma ?? null,
  };
}

export function resolveBdpmSourceVersion(
  fileDir: string,
  explicit?: string,
): string {
  if (explicit?.trim()) return explicit.trim();
  const base = fileDir.replace(/\\/g, "/").split("/").filter(Boolean).pop();
  if (base && /^\d{4}-\d{2}-\d{2}$/.test(base)) {
    return `bdpm-${base}`;
  }
  return "bdpm-unknown";
}

export async function parseBdpmFlatFileDirectory(
  options: BdpmFlatFileParseOptions,
): Promise<BdpmFlatFileParseResult> {
  const fileDir = options.fileDir;
  const warnings: string[] = [];
  const lineErrors: string[] = [];
  const filesProcessed: string[] = [];
  const fileEncodings: Record<string, string> = {};

  for (const required of BDPM_REQUIRED_MINIMAL) {
    try {
      await Deno.stat(join(fileDir, required));
    } catch {
      throw new BdpmMissingRequiredFileError(required, fileDir);
    }
  }

  const cipContent = await readBdpmFile(
    fileDir,
    BDPM_FILE_CIS_CIP,
    warnings,
    fileEncodings,
  );
  filesProcessed.push(BDPM_FILE_CIS_CIP);

  let compoByCis = new Map<string, CompoRow[]>();
  let atcByCis = new Map<string, string>();
  let cisByCode = new Map<string, CisSpecialtyRow>();

  for (const optional of BDPM_OPTIONAL_MINIMAL) {
    const path = join(fileDir, optional);
    try {
      await Deno.stat(path);
    } catch {
      warnings.push(`Optional BDPM file missing (skipped): ${optional}`);
      continue;
    }
    const content = await readBdpmFile(fileDir, optional, warnings, fileEncodings);
    filesProcessed.push(optional);
    if (optional === BDPM_FILE_CIS_COMPO) {
      compoByCis = parseCisCompoFile(content);
    } else if (optional === BDPM_FILE_CIS_ATC) {
      atcByCis = parseCisAtcFile(content);
    } else if (optional === BDPM_FILE_CIS) {
      cisByCode = parseCisFile(content);
    }
  }

  const cipRows = parseCisCipFile(cipContent, lineErrors);
  const records: NormalizedMedicationRecord[] = [];

  for (const [cip13, { row }] of cipRows) {
    const cisCode = row[0];
    const label = row[2];
    const adminStatus = row[3] ?? "";
    const commercialization = row[4] ?? "";
    const reimbursementRaw = row[8] ?? "";

    const compo = aggregateCompo(compoByCis.get(cisCode) ?? []);
    const cis = cisByCode.get(cisCode);
    const substances = compo.activeSubstance
      ? compo.activeSubstance.split(" + ")
      : [];
    const isControlled = inferControlled(substances);
    const prescriptionRequired = inferPrescriptionRequired(cis, substances) ||
      isControlled;
    const requiresSecureFlow = isControlled;
    const pkg = parsePackageFromLabel(label);
    const dosageForm = normalizeDosageForm(
      compo.dosageForm ?? cis?.dosageForm ?? null,
    );
    const strength = normalizeStrength(compo.strength);
    const brandName = cis?.denomination?.split(",")[0]?.trim() ?? null;
    const genericName = compo.activeSubstance?.split(" + ")[0] ?? null;

    const record: NormalizedMedicationRecord = {
      code: cip13,
      codeSystem: "CIP13",
      sourceSystem: "BDPM",
      sourceIdentifier: `cip-${cip13}`,
      name: label,
      normalizedDisplayName: buildNormalizedDisplayName({
        brandName,
        genericName,
        strength: compo.strength,
        dosageForm: compo.dosageForm ?? cis?.dosageForm,
      }),
      brandName,
      genericName,
      activeSubstance: compo.activeSubstance,
      dosageForm,
      strength,
      route: cis?.route?.toLowerCase() ?? null,
      boxSize: pkg.packageUnitCount,
      unit: pkg.packageUnitType,
      packageUnitCount: pkg.packageUnitCount,
      packageUnitType: pkg.packageUnitType,
      atcCode: atcByCis.get(cisCode) ?? null,
      isGeneric: false,
      isControlled,
      requiresSecureFlow,
      prescriptionRequired,
      countryCode: "FR",
      language: "fr",
      reimbursementRate: parseReimbursementRate(reimbursementRaw),
      marketingAuthorizationStatus: marketingStatusFromCip(
        adminStatus,
        commercialization,
      ),
      isActive: !commercialization.toLowerCase().includes("arrêt"),
      metadata: {
        bdpmFileSet: options.fileSet ?? "minimal",
        cisCode,
        cip7: row[1],
        bdpmAdminStatus: adminStatus,
        bdpmCommercialization: commercialization,
      },
    };

    records.push(record);
  }

  let finalRecords = records;
  if (options.limit != null && options.limit > 0 && records.length > options.limit) {
    finalRecords = records.slice(0, options.limit);
    warnings.push(
      `limit: emitted ${finalRecords.length} of ${records.length} parsed CIP13 row(s).`,
    );
  }

  return {
    sourceVersion: resolveBdpmSourceVersion(fileDir, options.sourceVersion),
    records: finalRecords,
    filesProcessed,
    warnings,
    lineErrors,
    fileEncodings,
  };
}
