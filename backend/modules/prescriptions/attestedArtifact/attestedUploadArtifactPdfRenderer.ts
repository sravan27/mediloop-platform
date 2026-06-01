import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

import {
  attestedUploadContentSourceDisclaimer,
  attestedUploadContentSourceLabel,
  attestedUploadProfessionalIdLabel,
  attestedUploadSigningLevelLabel,
} from "./attestedUploadArtifactLabels.ts";
import type {
  AttestedUploadContentSource,
  AttestedUploadSnapshotV1,
} from "../types/attestedUploadArtifact.types.ts";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const LINE_HEIGHT = 14;
const MAX_CHARS = 88;

function wrapText(text: string, maxChars: number = MAX_CHARS): string[] {
  const lines: string[] = [];
  const paragraphs = text.split(/\n/);
  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > maxChars) {
        if (current) lines.push(current);
        if (word.length > maxChars) {
          for (let i = 0; i < word.length; i += maxChars) {
            lines.push(word.slice(i, i + maxChars));
          }
          current = "";
        } else {
          current = word;
        }
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function renderAttestedUploadArtifactPdf(input: {
  snapshot: AttestedUploadSnapshotV1;
  contentSource: AttestedUploadContentSource;
  verificationUrl: string;
}): Promise<Uint8Array> {
  const { snapshot, contentSource, verificationUrl } = input;
  const pdf = await PDFDocument.create();
  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let y = PAGE_HEIGHT - MARGIN;

  function ensureSpace(lines: number) {
    if (y - lines * LINE_HEIGHT < MARGIN) {
      page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
    }
  }

  function drawLine(
    text: string,
    opts: { bold?: boolean; size?: number; indent?: number } = {},
  ) {
    const size = opts.size ?? 11;
    const lines = wrapText(text);
    for (const line of lines) {
      ensureSpace(1);
      page.drawText(line, {
        x: MARGIN + (opts.indent ?? 0),
        y,
        size,
        font: opts.bold ? fontBold : font,
        color: rgb(0.1, 0.1, 0.1),
      });
      y -= LINE_HEIGHT + (size > 11 ? 2 : 0);
    }
  }

  drawLine("Attested prescription summary", { bold: true, size: 16 });
  drawLine("Patient paper upload — doctor confirmed issuance", { size: 10 });
  y -= 6;

  const prescriberName = snapshot.prescriber.displayName ?? snapshot.prescriber.email;
  drawLine(prescriberName, { bold: true, size: 12 });
  drawLine(snapshot.prescriber.email, { size: 10 });

  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    margin: 1,
    width: 140,
  });
  const qrBytes = dataUrlToBytes(qrDataUrl);
  const qrImage = await pdf.embedPng(qrBytes);
  const qrSize = 108;
  page.drawImage(qrImage, {
    x: PAGE_WIDTH - MARGIN - qrSize,
    y: PAGE_HEIGHT - MARGIN - qrSize - 8,
    width: qrSize,
    height: qrSize,
  });

  y -= 8;
  drawLine(`Upload ref.: ${snapshot.documentVerification.uploadReference}`, {
    size: 10,
  });
  if (snapshot.prescriber.professionalId) {
    const idLabel = attestedUploadProfessionalIdLabel(
      snapshot.prescriber.professionalIdType,
    );
    drawLine(`${idLabel}: ${snapshot.prescriber.professionalId}`, { size: 10 });
  }
  drawLine(`Attested: ${snapshot.attestedAt}`, { size: 10 });
  drawLine(
    `Trust: ${snapshot.trust.provider} — ${
      attestedUploadSigningLevelLabel(snapshot.trust.signingLevel)
    }`,
    { size: 10 },
  );
  drawLine(`Source: ${attestedUploadContentSourceLabel(contentSource)}`, {
    size: 10,
  });

  if (snapshot.patient.displayName) {
    drawLine(`Patient: ${snapshot.patient.displayName}`, { size: 10 });
  }

  y -= 6;
  drawLine(attestedUploadContentSourceDisclaimer(contentSource), { size: 9 });

  if (snapshot.clinical?.items?.length) {
    y -= 8;
    drawLine("Medications (linked signed e-prescription)", { bold: true });
    for (const item of snapshot.clinical.items) {
      const qty = item.quantity ? ` — ${item.quantity}` : "";
      const dosage = item.dosageSummary ? ` (${item.dosageSummary})` : "";
      drawLine(`• ${item.medicationDisplay}${dosage}${qty}`, { indent: 8 });
    }
    drawLine(
      `Signed e-Rx: ${snapshot.clinical.signedAt} (${snapshot.clinical.jurisdiction})`,
      { size: 9 },
    );
  }

  y -= 8;
  drawLine("Verification", { bold: true });
  drawLine(verificationUrl, { size: 9 });
  drawLine(
    `Document SHA-256: ${snapshot.originalDocument.sha256.slice(0, 32)}…`,
    { size: 9 },
  );
  drawLine(
    "Scan the QR code or open the URL to verify attestation (no clinical data in QR).",
    { size: 9 },
  );

  return new Uint8Array(await pdf.save());
}
