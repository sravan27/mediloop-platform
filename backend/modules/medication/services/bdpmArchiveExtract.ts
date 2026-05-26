/**
 * Extract BDPM flat-file zip uploads for superadmin dashboard import.
 */

import { unzipSync } from "npm:fflate@0.8.2";
import { BDPM_FILE_CIS_CIP } from "../parsers/bdpmFlatFileNames.ts";
import { dirname, join } from "https://deno.land/std@0.224.0/path/mod.ts";

const MAX_ZIP_BYTES = 250 * 1024 * 1024;

export async function extractBdpmZipToTempDir(
  zipBytes: Uint8Array,
): Promise<{ tempRoot: string; fileDir: string; filesFound: string[] }> {
  if (zipBytes.length === 0) {
    throw new Error("Uploaded archive is empty.");
  }
  if (zipBytes.length > MAX_ZIP_BYTES) {
    throw new Error(
      `Archive exceeds maximum size (${MAX_ZIP_BYTES / (1024 * 1024)} MB).`,
    );
  }

  const tempRoot = await Deno.makeTempDir({ prefix: "mediloop-bdpm-" });
  const extractDir = join(tempRoot, "extracted");

  try {
    await Deno.mkdir(extractDir, { recursive: true });
    const entries = unzipSync(zipBytes);

    for (const [name, content] of Object.entries(entries)) {
      if (name.endsWith("/")) continue;
      const safe = name.replace(/^(\.\.(\/|\\|$))+/, "").replace(/^\/+/, "");
      if (!safe || safe.includes("..")) continue;
      const target = join(extractDir, safe);
      await Deno.mkdir(dirname(target), { recursive: true });
      await Deno.writeFile(target, content);
    }

    const fileDir = await findDirectoryContainingBdpmFile(extractDir);
    if (!fileDir) {
      throw new Error(
        `Required file ${BDPM_FILE_CIS_CIP} was not found in the archive.`,
      );
    }

    const filesFound: string[] = [];
    for await (const entry of Deno.readDir(fileDir)) {
      if (entry.isFile) filesFound.push(entry.name);
    }

    return { tempRoot, fileDir, filesFound };
  } catch (err) {
    await safeRemoveDir(tempRoot);
    throw err;
  }
}

export async function safeRemoveDir(path: string): Promise<void> {
  try {
    await Deno.remove(path, { recursive: true });
  } catch {
    // ignore cleanup errors
  }
}

async function findDirectoryContainingBdpmFile(
  root: string,
): Promise<string | null> {
  const queue = [root];
  while (queue.length > 0) {
    const dir = queue.shift()!;
    for await (const entry of Deno.readDir(dir)) {
      const full = join(dir, entry.name);
      if (entry.isFile && entry.name === BDPM_FILE_CIS_CIP) {
        return dir;
      }
      if (entry.isDirectory) {
        queue.push(full);
      }
    }
  }
  return null;
}
