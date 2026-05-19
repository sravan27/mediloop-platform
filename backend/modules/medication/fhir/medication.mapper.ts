/**
 * FHIR R4 Medication mapper — catalog row → HAPI resource shape.
 *
 * Prescription items remain MedicationRequest; this mirrors reference data only.
 */

import type { MedicationReference } from "../../prescriptions/medication/medicationLookupAdapter.ts";

export interface MediloopMedicationFhirInput {
  catalogId: string;
  tenantId: string;
  reference: Pick<
    MedicationReference,
    | "code"
    | "codeSystem"
    | "name"
    | "activeSubstance"
    | "strength"
    | "dosageForm"
    | "isActive"
  >;
  atcCode?: string | null;
}

export function toFhirMedication(input: MediloopMedicationFhirInput) {
  const { reference: ref } = input;
  const ingredients = ref.activeSubstance
    ? [{
      itemCodeableConcept: { text: ref.activeSubstance },
    }]
    : undefined;

  return {
    resourceType: "Medication" as const,
    meta: {
      tag: [
        {
          system: "https://mediloop.com/fhir/tags/tenant-id",
          code: input.tenantId,
        },
        {
          system: "https://mediloop.com/fhir/tags/source",
          code: "mediloop-medication-catalog",
        },
      ],
    },
    identifier: [
      {
        system: `https://mediloop.com/medication/${ref.codeSystem}`,
        value: ref.code,
      },
      {
        system: "https://mediloop.com/ids/medication-catalog",
        value: input.catalogId,
      },
    ],
    code: {
      coding: [
        {
          system: `https://mediloop.com/medication/${ref.codeSystem}`,
          code: ref.code,
          display: ref.name,
        },
        ...(input.atcCode
          ? [{
            system: "http://www.whocc.no/atc",
            code: input.atcCode,
          }]
          : []),
      ],
      text: ref.name,
    },
    status: ref.isActive ? "active" : "inactive",
    form: ref.dosageForm ? { text: ref.dosageForm } : undefined,
    ...(ingredients ? { ingredient: ingredients } : {}),
    extension: ref.strength
      ? [{
        url: "https://mediloop.com/fhir/StructureDefinition/medication-strength-text",
        valueString: ref.strength,
      }]
      : [],
  };
}
