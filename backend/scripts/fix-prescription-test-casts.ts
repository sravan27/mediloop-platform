/**
 * Fix Deno prescription test type-check failures (Partial<T> spread + new required fields).
 * Processes one helper function at a time to avoid cross-function regex damage.
 */

type FnPatch = { name: string; type: string };

const FN_PATCHES: FnPatch[] = [
  { name: "fakeRx", type: "Prescription" },
  { name: "fakePrescription", type: "Prescription" },
  { name: "baseRx", type: "Prescription" },
  { name: "fakePlan", type: "RecurringPrescriptionPlan" },
  { name: "basePlan", type: "RecurringPrescriptionPlan" },
  { name: "makeItem", type: "PharmacyStockItem" },
  { name: "fakeStock", type: "PharmacyStockItem" },
  { name: "fakeInbox", type: "PharmacyInboxItem" },
  { name: "baseRequest", type: "RefillRequest" },
];

const PRESCRIPTION_BLOCK =
  `    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
`;

const PLAN_BLOCK = `    securedRefillMode: "inherit",
    lastReminderSentAt: null,
    lastReminderDueDate: null,
`;

const REFILL_BLOCK = `    reviewStatus: "pending_review",
    reviewNote: null,
    reviewedByUserId: null,
    reviewedByMembershipId: null,
    reviewedAt: null,
    followUpRequestedAt: null,
    manualReviewRequiredAt: null,
`;

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for await (const entry of Deno.readDir(dir)) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory) out.push(...await walk(path));
    else if (entry.name.endsWith(".ts")) out.push(path);
  }
  return out;
}

function patchFunctionBlock(block: string, fn: FnPatch): string {
  const header = new RegExp(`function ${fn.name}\\(`);
  if (!header.test(block)) return block;
  if (!block.includes(`): ${fn.type}`)) return block;

  let next = block;

  if (fn.type === "Prescription" && next.includes("officialSystemStatus:") &&
    !next.includes("prescriptionSecurityLevel:")) {
    next = next.replace(
      /(    officialSystemStatus: "[^"]+",\r?\n)/,
      `$1${PRESCRIPTION_BLOCK}`,
    );
  }

  if (fn.type === "RecurringPrescriptionPlan" &&
    next.includes("requiresDoctorApprovalEachTime:") &&
    !next.includes("securedRefillMode:")) {
    next = next.replace(
      /(    requiresDoctorApprovalEachTime: (?:true|false),\r?\n)(    notes: null,\r?\n)/,
      `$1${PLAN_BLOCK}$2`,
    );
  }

  if (fn.type === "RefillRequest") {
    next = next.replace(/reviewStatus: "pending",/g, 'reviewStatus: "pending_review",');
    next = next.replace(
      /(    status: "pending_doctor_approval",\r?\n)(?!    reviewStatus:)/,
      `$1${REFILL_BLOCK}`,
    );
  }

  if (fn.type === "PharmacyInboxItem" && next.includes("preparationStartedByMembershipId:") &&
    !next.includes("refillRequestId:")) {
    next = next.replace(
      /(    preparationStartedByMembershipId: [^\n]+,\r?\n)(    updatedAt:)/,
      `$1    refillRequestId: null,\n$2`,
    );
  }

  if (fn.type === "PharmacyStockItem" && next.includes("pharmacyTenantId:") &&
    !next.includes("medicationCatalogId:")) {
    next = next.replace(
      /(    pharmacyTenantId: [^\n]+,\r?\n)(    medicationCode:)/,
      `$1    medicationCatalogId: null,\n$2`,
    );
  }

  next = next.replace(
    /(return \{[\s\S]*?\.\.\.overrides,\r?\n  \});/,
    (_m, head) => head.includes(` as ${fn.type}`) ? _m : `${head} as ${fn.type};`,
  );

  // Helpers without ...overrides (e.g. orderLifecycleUat fakeRx()).
  if (!next.includes(` as ${fn.type}`)) {
    next = next.replace(
      new RegExp(`(function ${fn.name}\\([\\s\\S]*?return \\{[\\s\\S]*?\\r?\\n  \\});`),
      (_m, head) => head.includes(` as ${fn.type}`) ? _m : `${head} as ${fn.type};`,
    );
  }

  return next;
}

function patchSupplierOrderDetail(content: string): string {
  return content.replace(
    /(        items: \[\],\r?\n)(      \},)/g,
    (match, itemsLine, close) => {
      if (itemsLine.includes("actors:")) return match;
      return `${itemsLine}        actors: {
          createdByUserId: "00000000-0000-4000-8000-000000000001",
          submittedByUserId: null,
          receivedByUserId: null,
        },
        stockReceipts: [],
${close}`;
    },
  );
}

function patchMarketplaceListItem(content: string): string {
  if (!content.includes("PharmacyMarketplaceProductListItem")) return content;
  if (content.includes("isParapharmacy:")) return content;
  return content.replace(
    /(    hasListing: true,\r?\n)(  \};)/g,
    `$1    isParapharmacy: false,\n$2`,
  );
}

function patchStockListItem(content: string): string {
  if (!content.includes("PharmacyStockListItem")) return content;
  if (content.includes("isParapharmacy:")) return content;
  return content.replace(
    /(    controlledSubstanceFlag: false,\r?\n)(  \};)/g,
    `$1    isMarketplaceEligible: false,\n    hasMarketplaceListing: false,\n    isParapharmacy: false,\n$2`,
  );
}

function patchReorderProposal(content: string): string {
  if (!content.includes("ReorderProposal")) return content;
  if (content.includes("b2bSupplierProductId:")) return content;
  return content.replace(
    /(    stockItemId: [^\n]+,\r?\n)(    suggestedQuantity:)/g,
    `$1    b2bSupplierProductId: null,\n$2`,
  );
}

function patchFile(content: string): string {
  const fnBoundary = /\n(?=function )/g;
  const chunks = content.split(fnBoundary);
  let body = chunks[0] ?? "";
  for (let i = 1; i < chunks.length; i++) {
    let chunk = chunks[i]!;
    for (const fn of FN_PATCHES) chunk = patchFunctionBlock(chunk, fn);
    body += (i === 1 && !content.startsWith("function ") ? "" : "\n") + chunk;
  }
  if (content.startsWith("function ")) {
    body = content.split(fnBoundary).length === 1 ? patchFileFunctionsOnly(content) : body;
  }
  body = patchSupplierOrderDetail(body);
  body = patchMarketplaceListItem(body);
  body = patchStockListItem(body);
  body = patchReorderProposal(body);
  return body;
}

function patchFileFunctionsOnly(content: string): string {
  let next = content;
  for (const fn of FN_PATCHES) next = patchFunctionBlock(next, fn);
  next = patchSupplierOrderDetail(next);
  next = patchMarketplaceListItem(next);
  next = patchStockListItem(next);
  next = patchReorderProposal(next);
  return next;
}

let changed = 0;
for (const file of await walk("tests")) {
  const original = await Deno.readTextFile(file);
  const updated = original.startsWith("function ")
    ? patchFileFunctionsOnly(original)
    : patchFile(original);
  if (updated !== original) {
    await Deno.writeTextFile(file, updated);
    changed++;
    console.log("patched", file);
  }
}
console.log(`done — ${changed} file(s)`);
