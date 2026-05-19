/**
 * BDPM flat files from ANSM are often ISO-8859-1 / Windows-1252 (Latin-1),
 * not UTF-8 — despite some portal notes. Reading as UTF-8 corrupts French text
 * (e.g. "comprimé" → replacement char or mojibake).
 */

export type BdpmTextEncoding = "utf-8" | "windows-1252";

export type BdpmEncodingMode = BdpmTextEncoding | "auto";

export interface BdpmDecodedText {
  text: string;
  encoding: BdpmTextEncoding;
  warnings: string[];
}

const UTF8_DECODER_STRICT = new TextDecoder("utf-8", { fatal: true });
const WIN1252_DECODER = new TextDecoder("windows-1252");

/** True when every byte sequence is valid UTF-8. */
export function isValidUtf8(bytes: Uint8Array): boolean {
  try {
    UTF8_DECODER_STRICT.decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/**
 * Heuristic: invalid UTF-8 → Windows-1252 (ANSM Latin-1 superset for French).
 * Valid UTF-8 → keep UTF-8 (golden fixtures, re-exported drops).
 */
export function detectBdpmTextEncoding(bytes: Uint8Array): BdpmTextEncoding {
  if (isValidUtf8(bytes)) return "utf-8";
  return "windows-1252";
}

export function resolveBdpmEncodingMode(): BdpmEncodingMode {
  const raw = (Deno.env.get("BDPM_FILE_ENCODING") ?? "auto").trim().toLowerCase();
  if (raw === "utf-8" || raw === "utf8") return "utf-8";
  if (
    raw === "windows-1252" || raw === "cp1252" || raw === "latin1" ||
    raw === "iso-8859-1"
  ) {
    return "windows-1252";
  }
  return "auto";
}

export function decodeBdpmFileBytes(
  bytes: Uint8Array,
  fileName: string,
  mode: BdpmEncodingMode = resolveBdpmEncodingMode(),
): BdpmDecodedText {
  const warnings: string[] = [];
  let encoding: BdpmTextEncoding;

  if (mode === "auto") {
    encoding = detectBdpmTextEncoding(bytes);
    if (encoding === "windows-1252") {
      warnings.push(
        `${fileName}: not valid UTF-8; decoded as Windows-1252 (ANSM Latin-1).`,
      );
    }
  } else {
    encoding = mode;
    if (mode === "utf-8" && !isValidUtf8(bytes)) {
      warnings.push(
        `${fileName}: BDPM_FILE_ENCODING=utf-8 but file contains non-UTF-8 bytes.`,
      );
    }
  }

  const decoder = encoding === "utf-8"
    ? new TextDecoder("utf-8")
    : WIN1252_DECODER;

  return { text: decoder.decode(bytes), encoding, warnings };
}
