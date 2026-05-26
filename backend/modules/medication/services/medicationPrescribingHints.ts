/**
 * Default posology hints for prescribers — derived from catalog fields (+ optional metadata).
 * BDPM flat files do not include full RCP posology; VIDAL enrichment is not enabled yet.
 */

export type MedicationPrescribingHintInput = {
  dosageForm?: string | null;
  route?: string | null;
  strength?: string | null;
  packageUnitType?: string | null;
  packageUnitCount?: number | null;
  activeSubstance?: string | null;
  metadata?: Record<string, unknown> | null;
};

function metadataPosologyText(
  metadata: Record<string, unknown> | null | undefined,
): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const keys = [
    "posologyText",
    "posology",
    "defaultPosology",
    "patientInstructions",
    "priseRepas",
    "administrationInstructions",
  ];
  for (const key of keys) {
    const raw = metadata[key];
    if (typeof raw === "string" && raw.trim()) return raw.trim();
  }
  return null;
}

function routeLabelFr(route: string): string | null {
  const r = route.trim().toLowerCase();
  if (!r) return null;
  if (r === "oral" || r.includes("oral") || r.includes("bucc") || r.includes("subling")) {
    return "Voie orale";
  }
  if (r.includes("cutan") || r.includes("topique") || r.includes("topical")) {
    return "Voie cutanée";
  }
  if (r.includes("nasal")) return "Voie nasale";
  if (r.includes("rectal")) return "Voie rectale";
  if (r.includes("vaginal")) return "Voie vaginale";
  if (r.includes("inject") || r.includes("intravenous") || r.includes(" iv")) {
    return "Voie injectable";
  }
  if (r.includes("inhal")) return "Voie inhalée";
  if (r.includes("ophtalm")) return "Voie ophtalmique";
  if (r.includes("auricul")) return "Voie auriculaire";
  return `Voie ${r.replace(/_/g, " ")}`;
}

function dosageFormAdministrationHint(dosageForm: string): string | null {
  const f = dosageForm.trim().toLowerCase();
  if (!f) return null;
  if (f.includes("comprimé") || f.includes("comprime") || f.includes("tablet")) {
    return "Avaler avec un verre d'eau. En général pendant ou en dehors des repas (sauf avis contraire dans la notice).";
  }
  if (f.includes("gélule") || f.includes("gelule") || f.includes("capsule")) {
    return "Avaler la gélule entière avec de l'eau, sans ouvrir (sauf avis contraire).";
  }
  if (f.includes("sachet") || f.includes("poudre") || f.includes("granul")) {
    return "Diluer ou dissoudre selon la notice avant administration.";
  }
  if (f.includes("sirop") || f.includes("solution buvable") || f.includes("suspension buvable")) {
    return "Bien agiter si suspension; utiliser le matériel doseur fourni.";
  }
  if (f.includes("supposit")) {
    return "Administrer par voie rectale selon la notice.";
  }
  if (f.includes("pommade") || f.includes("crème") || f.includes("gel ") || f.includes("gel,")) {
    return "Appliquer en couche fine sur la zone concernée; se laver les mains après application.";
  }
  if (f.includes("patch") || f.includes("dispositif transdermique")) {
    return "Appliquer le dispositif transdermique sur une peau propre et sèche; respecter la durée portée indiquée.";
  }
  if (f.includes("spray") || f.includes("aérosol") || f.includes("aerosol")) {
    return "Respecter le mode d'inhalation ou pulvérisation indiqué sur la notice.";
  }
  if (f.includes("goutte") || f.includes("collyre")) {
    return "Respecter le mode d'instillation et l'hygiène indiqués sur la notice.";
  }
  if (f.includes("inject") || f.includes("ampoule") || f.includes("seringue")) {
    return "Administration par voie injectable — respecter la notice et le protocole de préparation.";
  }
  return null;
}

/**
 * Build a short free-text posology hint for prescription line defaults.
 * Returns null when there is nothing useful to suggest.
 */
export function buildMedicationPrescribingHint(
  input: MedicationPrescribingHintInput,
): string | null {
  const fromMeta = metadataPosologyText(input.metadata);
  if (fromMeta) return fromMeta;

  const parts: string[] = [];
  const routeHint = input.route ? routeLabelFr(input.route) : null;
  const formHint = input.dosageForm
    ? dosageFormAdministrationHint(input.dosageForm)
    : null;

  if (routeHint) parts.push(routeHint);
  if (input.dosageForm?.trim()) {
    parts.push(input.dosageForm.trim());
  }
  if (input.strength?.trim()) {
    parts.push(input.strength.trim());
  }
  if (formHint) parts.push(formHint);
  if (input.packageUnitCount != null && input.packageUnitCount > 0 && input.packageUnitType) {
    parts.push(
      `Conditionnement : ${input.packageUnitCount} ${input.packageUnitType.trim()}.`,
    );
  }

  const text = parts.join(" ").replace(/\s+/g, " ").trim();
  return text.length > 0 ? text : null;
}
