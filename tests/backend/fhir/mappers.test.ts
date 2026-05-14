import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { toFhirPatient } from "../../../backend/modules/fhir/resources/patient.mapper.ts";
import { toFhirPractitioner } from "../../../backend/modules/fhir/resources/practitioner.mapper.ts";
import { toFhirOrganization } from "../../../backend/modules/fhir/resources/organization.mapper.ts";
import { toFhirMedicationRequest } from "../../../backend/modules/fhir/resources/medication-request.mapper.ts";
import { toFhirMedicationDispense } from "../../../backend/modules/fhir/resources/medication-dispense.mapper.ts";
import { toFhirDocumentReference } from "../../../backend/modules/fhir/resources/document-reference.mapper.ts";
import { toFhirImmunization } from "../../../backend/modules/fhir/resources/immunization.mapper.ts";
import { toFhirObservation } from "../../../backend/modules/fhir/resources/observation.mapper.ts";

Deno.test("Patient mapper — full fields", () => {
  const result = toFhirPatient({
    id: "patient-uuid-1",
    tenantId: "tenant-uuid-1",
    firstName: "John",
    lastName: "Doe",
    birthDate: "1990-03-15",
    gender: "male",
    email: "john@example.com",
    phone: "+352 691 123 456",
  });

  assertEquals(result.resourceType, "Patient");
  assertEquals(result.active, true);
  assertEquals(result.identifier[0].system, "https://mediloop.com/ids/patient");
  assertEquals(result.identifier[0].value, "patient-uuid-1");
  assertEquals(result.name[0].family, "Doe");
  assertEquals(result.name[0].given[0], "John");
  assertEquals(result.birthDate, "1990-03-15");
  assertEquals(result.gender, "male");
  assertEquals(result.telecom.length, 2);
  assertEquals(result.meta.tag.length, 2);
  assertEquals(result.meta.tag[0].code, "tenant-uuid-1");
  assertEquals(result.meta.tag[1].code, "mediloop");
});

Deno.test("Patient mapper — minimal fields (no tenant, no optional)", () => {
  const result = toFhirPatient({
    id: "patient-uuid-2",
    firstName: "Jane",
    lastName: "Smith",
  });

  assertEquals(result.resourceType, "Patient");
  assertEquals(result.identifier[0].value, "patient-uuid-2");
  assertEquals(result.meta.tag.length, 1);
  assertEquals(result.meta.tag[0].code, "mediloop");
  assertEquals(result.telecom.length, 0);
  assertEquals("birthDate" in result, false);
  assertEquals("gender" in result, false);
});

Deno.test("Practitioner mapper — full fields", () => {
  const result = toFhirPractitioner({
    id: "doc-uuid-1",
    firstName: "Marie",
    lastName: "Dupont",
    email: "marie@clinic.lu",
    phone: "+352 26 123 456",
    profession: "doctor",
    nationalIdentifier: "LU-DOC-12345",
  });

  assertEquals(result.resourceType, "Practitioner");
  assertEquals(result.active, true);
  assertEquals(result.identifier.length, 2);
  assertEquals(result.identifier[0].value, "doc-uuid-1");
  assertEquals(result.identifier[1].system, "https://mediloop.com/ids/national-practitioner");
  assertEquals(result.identifier[1].value, "LU-DOC-12345");
  assertEquals(result.name[0].family, "Dupont");
  assertEquals(result.qualification![0].code.text, "doctor");
  assertEquals(result.telecom.length, 2);
});

Deno.test("Practitioner mapper — minimal (no profession, no national ID)", () => {
  const result = toFhirPractitioner({
    id: "doc-uuid-2",
    firstName: "Hans",
    lastName: "Mueller",
  });

  assertEquals(result.identifier.length, 1);
  assertEquals(result.qualification!.length, 0);
  assertEquals(result.telecom.length, 0);
});

Deno.test("Organization mapper — pharmacy", () => {
  const result = toFhirOrganization({
    id: "org-uuid-1",
    designation: "Pharmacie Centrale",
    type: "pharmacy",
    phone: "+352 47 12 34",
    email: "info@pharma-centrale.lu",
  });

  assertEquals(result.resourceType, "Organization");
  assertEquals(result.active, true);
  assertEquals(result.name, "Pharmacie Centrale");
  assertEquals(result.type[0].text, "pharmacy");
  assertEquals(result.identifier[0].value, "org-uuid-1");
  assertEquals(result.telecom.length, 2);
});

Deno.test("MedicationRequest mapper — full fields", () => {
  const result = toFhirMedicationRequest({
    id: "rx-uuid-1",
    tenantId: "tenant-uuid-1",
    patientFhirId: "fhir-patient-123",
    practitionerFhirId: "fhir-practitioner-456",
    medicationName: "Amoxicillin 500mg",
    dosageText: "1 capsule 3 times per day for 7 days",
    reasonText: "Upper respiratory infection",
    status: "active",
  });

  assertEquals(result.resourceType, "MedicationRequest");
  assertEquals(result.status, "active");
  assertEquals(result.intent, "order");
  assertEquals(result.medicationCodeableConcept.text, "Amoxicillin 500mg");
  assertEquals(result.subject.reference, "Patient/fhir-patient-123");
  assertEquals(result.requester.reference, "Practitioner/fhir-practitioner-456");
  assertEquals(result.dosageInstruction[0].text, "1 capsule 3 times per day for 7 days");
  assertExists(result.reasonCode);
  assertEquals(result.reasonCode![0].text, "Upper respiratory infection");
  assertEquals(result.meta.tag[0].code, "tenant-uuid-1");
  assertEquals(result.identifier[0].system, "https://mediloop.com/ids/prescription");
});

Deno.test("MedicationRequest mapper — defaults (no reason, no status)", () => {
  const result = toFhirMedicationRequest({
    id: "rx-uuid-2",
    tenantId: "tenant-uuid-2",
    patientFhirId: "fhir-patient-789",
    practitionerFhirId: "fhir-practitioner-012",
    medicationName: "Ibuprofen 400mg",
    dosageText: "1 tablet twice daily",
  });

  assertEquals(result.status, "active");
  assertEquals("reasonCode" in result, false);
  assertExists(result.authoredOn);
});

Deno.test("MedicationDispense mapper — with MedicationRequest link", () => {
  const result = toFhirMedicationDispense({
    id: "disp-uuid-1",
    tenantId: "tenant-uuid-1",
    patientFhirId: "fhir-patient-123",
    pharmacyOrganizationFhirId: "fhir-org-789",
    medicationRequestFhirId: "fhir-medrx-456",
    medicationName: "Amoxicillin 500mg",
    quantityText: "21 capsules",
    whenHandedOver: "2026-05-12T10:30:00Z",
  });

  assertEquals(result.resourceType, "MedicationDispense");
  assertEquals(result.status, "completed");
  assertEquals(result.subject.reference, "Patient/fhir-patient-123");
  assertEquals(result.performer[0].actor.reference, "Organization/fhir-org-789");
  assertExists(result.authorizingPrescription);
  assertEquals(result.authorizingPrescription![0].reference, "MedicationRequest/fhir-medrx-456");
  assertEquals(result.quantity!.unit, "21 capsules");
});

Deno.test("MedicationDispense mapper — numeric quantity + coded medication + Practitioner performer (PR 7)", () => {
  const result = toFhirMedicationDispense({
    id: "order-item-uuid-1",
    tenantId: "tenant-uuid-1",
    patientFhirId: "fhir-patient-123",
    pharmacyOrganizationFhirId: "fhir-org-789",
    practitionerFhirId: "fhir-pract-456",
    medicationRequestFhirId: "fhir-medrx-456",
    medicationName: "Doliprane 500mg",
    medicationCode: { system: "CIS", code: "CIS-12345" },
    quantity: 30,
    quantityUnit: "tablets",
    whenHandedOver: "2026-05-14T05:30:00Z",
  });

  // Performer list now carries Organization THEN Practitioner.
  assertEquals(result.performer.length, 2);
  assertEquals(result.performer[0].actor.reference, "Organization/fhir-org-789");
  assertEquals(result.performer[1].actor.reference, "Practitioner/fhir-pract-456");
  // Coded medication concept.
  const med = result.medicationCodeableConcept as {
    text: string;
    coding: Array<{ system: string; code: string; display?: string }>;
  };
  assertEquals(med.text, "Doliprane 500mg");
  assertEquals(med.coding[0].code, "CIS-12345");
  assertEquals(med.coding[0].display, "Doliprane 500mg");
  // Numeric quantity with explicit unit.
  assertEquals(result.quantity!.value, 30);
  assertEquals(result.quantity!.unit, "tablets");
  // Identifier round-trips the Mediloop order-item id.
  assertEquals(result.identifier[0].value, "order-item-uuid-1");
});

Deno.test("MedicationDispense mapper — numeric quantity without unit, no Practitioner, no MR (PR 7 graceful path)", () => {
  const result = toFhirMedicationDispense({
    id: "order-item-uuid-2",
    tenantId: "tenant-uuid-1",
    patientFhirId: "fhir-patient-123",
    pharmacyOrganizationFhirId: "fhir-org-789",
    medicationName: "Generic 500mg",
    quantity: 14,
  });

  // No Practitioner performer when not provided.
  assertEquals(result.performer.length, 1);
  // No authorizingPrescription when MR mapping is absent.
  assertEquals("authorizingPrescription" in result, false);
  // Quantity carries value but no unit.
  assertEquals(result.quantity!.value, 14);
  assertEquals(result.quantity!.unit, undefined);
  // No coding[] when no medicationCode supplied.
  assertEquals(
    "coding" in (result.medicationCodeableConcept as Record<string, unknown>),
    false,
  );
});

Deno.test("DocumentReference mapper — prescription PDF", () => {
  const result = toFhirDocumentReference({
    id: "doc-uuid-1",
    tenantId: "tenant-uuid-1",
    patientFhirId: "fhir-patient-123",
    authorPractitionerFhirId: "fhir-practitioner-456",
    title: "Prescription #RX-2026-001",
    contentType: "application/pdf",
    fileUrl: "https://r2.mediloop.com/docs/rx-001.pdf",
    documentTypeText: "Prescription",
  });

  assertEquals(result.resourceType, "DocumentReference");
  assertEquals(result.status, "current");
  assertEquals(result.docStatus, "final");
  assertEquals(result.subject.reference, "Patient/fhir-patient-123");
  assertExists(result.author);
  assertEquals(result.author![0].reference, "Practitioner/fhir-practitioner-456");
  assertEquals(result.content[0].attachment.contentType, "application/pdf");
  assertEquals(result.content[0].attachment.url, "https://r2.mediloop.com/docs/rx-001.pdf");
  assertEquals(result.type.text, "Prescription");
});

Deno.test("Immunization mapper — with performer", () => {
  const result = toFhirImmunization({
    id: "imm-uuid-1",
    tenantId: "tenant-uuid-1",
    patientFhirId: "fhir-patient-123",
    vaccineName: "COVID-19 mRNA Vaccine (Comirnaty)",
    occurrenceDateTime: "2026-01-15T09:00:00Z",
    lotNumber: "EW8902",
    performerFhirId: "fhir-practitioner-456",
  });

  assertEquals(result.resourceType, "Immunization");
  assertEquals(result.status, "completed");
  assertEquals(result.vaccineCode.text, "COVID-19 mRNA Vaccine (Comirnaty)");
  assertEquals(result.patient.reference, "Patient/fhir-patient-123");
  assertEquals(result.occurrenceDateTime, "2026-01-15T09:00:00Z");
  assertEquals(result.lotNumber, "EW8902");
  assertExists(result.performer);
  assertEquals(result.performer![0].actor.reference, "Practitioner/fhir-practitioner-456");
});

Deno.test("Observation mapper — heart rate from wearable", () => {
  const result = toFhirObservation({
    id: "obs-uuid-1",
    tenantId: "tenant-uuid-1",
    patientFhirId: "fhir-patient-123",
    codeText: "Heart rate",
    value: 72,
    unit: "bpm",
    effectiveDateTime: "2026-05-12T08:00:00Z",
    source: "wearable",
  });

  assertEquals(result.resourceType, "Observation");
  assertEquals(result.status, "final");
  assertEquals(result.code.text, "Heart rate");
  assertEquals(result.subject.reference, "Patient/fhir-patient-123");
  assertEquals(result.effectiveDateTime, "2026-05-12T08:00:00Z");
  assertExists(result.valueQuantity);
  assertEquals(result.valueQuantity!.value, 72);
  assertEquals(result.valueQuantity!.unit, "bpm");
  assertEquals(result.meta.tag[1].code, "wearable");
});

Deno.test("Observation mapper — no value (text-only observation)", () => {
  const result = toFhirObservation({
    id: "obs-uuid-2",
    patientFhirId: "fhir-patient-456",
    codeText: "Sleep quality assessment",
  });

  assertEquals(result.resourceType, "Observation");
  assertEquals("valueQuantity" in result, false);
  assertEquals(result.meta.tag[0].code, "mediloop");
});
