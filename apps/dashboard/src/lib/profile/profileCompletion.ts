import type { Address, NextOfKin } from "@/components/settings/types";
import type { UserProfile } from "@/types/user";

export type ProfileCompletionField = {
  id: string;
  tab: string;
  label: string;
  filled: boolean;
};

export type ProfileCompletionResult = {
  percent: number;
  filledCount: number;
  totalCount: number;
  fields: ProfileCompletionField[];
};

export type ProfileCompletionInput = {
  role: string | null;
  profile: UserProfile | null | undefined;
  addresses: Address[];
  nextOfKinContacts: NextOfKin[];
  hasDefaultPharmacy: boolean;
  hasDoctorConnection: boolean;
  hasPaymentMethod: boolean;
};

function isNonEmpty(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function pickDefaultAddress(addresses: Address[]): Address | null {
  if (!addresses.length) return null;
  return addresses.find((a) => a.is_default) ?? addresses[0] ?? null;
}

function pickPrimaryNextOfKin(contacts: NextOfKin[]): NextOfKin | null {
  return contacts[0] ?? null;
}

function patientFields(input: ProfileCompletionInput): ProfileCompletionField[] {
  const profile = input.profile;
  const address = pickDefaultAddress(input.addresses);
  const nok = pickPrimaryNextOfKin(input.nextOfKinContacts);

  return [
    {
      id: "avatar",
      tab: "personal",
      label: "Profile photo",
      filled: isNonEmpty(profile?.avatar_url),
    },
    {
      id: "date_of_birth",
      tab: "personal",
      label: "Date of birth",
      filled: isNonEmpty(profile?.date_of_birth),
    },
    {
      id: "cns_number",
      tab: "personal",
      label: "CNS number",
      filled: isNonEmpty(profile?.cns_number),
    },
    {
      id: "cns_card",
      tab: "personal",
      label: "CNS card scan",
      filled: isNonEmpty(profile?.cns_card_front),
    },
    {
      id: "address_street",
      tab: "addresses",
      label: "Street address",
      filled: isNonEmpty(address?.street),
    },
    {
      id: "address_city",
      tab: "addresses",
      label: "City",
      filled: isNonEmpty(address?.city),
    },
    {
      id: "address_postal_code",
      tab: "addresses",
      label: "Postal code",
      filled: isNonEmpty(address?.postal_code),
    },
    {
      id: "address_country",
      tab: "addresses",
      label: "Country",
      filled: isNonEmpty(address?.country),
    },
    {
      id: "nok_name",
      tab: "nextofkin",
      label: "Next of kin name",
      filled: isNonEmpty(nok?.full_name),
    },
    {
      id: "nok_phone",
      tab: "nextofkin",
      label: "Next of kin phone",
      filled: isNonEmpty(nok?.phone_number),
    },
    {
      id: "nok_relation",
      tab: "nextofkin",
      label: "Next of kin relation",
      filled: isNonEmpty(nok?.relation),
    },
    {
      id: "nok_street",
      tab: "nextofkin",
      label: "Next of kin street",
      filled: isNonEmpty(nok?.street),
    },
    {
      id: "nok_city",
      tab: "nextofkin",
      label: "Next of kin city",
      filled: isNonEmpty(nok?.city),
    },
    {
      id: "nok_postal_code",
      tab: "nextofkin",
      label: "Next of kin postal code",
      filled: isNonEmpty(nok?.postal_code),
    },
    {
      id: "nok_country",
      tab: "nextofkin",
      label: "Next of kin country",
      filled: isNonEmpty(nok?.country),
    },
    {
      id: "default_pharmacy",
      tab: "pharmacy",
      label: "Default pharmacy",
      filled: input.hasDefaultPharmacy,
    },
    {
      id: "doctor",
      tab: "doctor",
      label: "My doctor",
      filled: input.hasDoctorConnection,
    },
    {
      id: "payment_method",
      tab: "payment",
      label: "Saved payment method",
      filled: input.hasPaymentMethod,
    },
  ];
}

function professionalFields(input: ProfileCompletionInput): ProfileCompletionField[] {
  const profile = input.profile;
  const address = pickDefaultAddress(input.addresses);
  const nok = pickPrimaryNextOfKin(input.nextOfKinContacts);
  const role = (input.role ?? "").toLowerCase();

  const fields: ProfileCompletionField[] = [
    {
      id: "avatar",
      tab: "personal",
      label: "Profile photo",
      filled: isNonEmpty(profile?.avatar_url),
    },
    {
      id: "date_of_birth",
      tab: "personal",
      label: "Date of birth",
      filled: isNonEmpty(profile?.date_of_birth),
    },
    {
      id: "phone_number",
      tab: "personal",
      label: "Phone number",
      filled: isNonEmpty(profile?.phone_number),
    },
    {
      id: "address_street",
      tab: "addresses",
      label: "Street address",
      filled: isNonEmpty(address?.street),
    },
    {
      id: "address_city",
      tab: "addresses",
      label: "City",
      filled: isNonEmpty(address?.city),
    },
    {
      id: "address_postal_code",
      tab: "addresses",
      label: "Postal code",
      filled: isNonEmpty(address?.postal_code),
    },
    {
      id: "address_country",
      tab: "addresses",
      label: "Country",
      filled: isNonEmpty(address?.country),
    },
    {
      id: "nok_name",
      tab: "nextofkin",
      label: "Next of kin name",
      filled: isNonEmpty(nok?.full_name),
    },
    {
      id: "nok_phone",
      tab: "nextofkin",
      label: "Next of kin phone",
      filled: isNonEmpty(nok?.phone_number),
    },
    {
      id: "nok_relation",
      tab: "nextofkin",
      label: "Next of kin relation",
      filled: isNonEmpty(nok?.relation),
    },
    {
      id: "nok_street",
      tab: "nextofkin",
      label: "Next of kin street",
      filled: isNonEmpty(nok?.street),
    },
    {
      id: "nok_city",
      tab: "nextofkin",
      label: "Next of kin city",
      filled: isNonEmpty(nok?.city),
    },
    {
      id: "nok_postal_code",
      tab: "nextofkin",
      label: "Next of kin postal code",
      filled: isNonEmpty(nok?.postal_code),
    },
    {
      id: "nok_country",
      tab: "nextofkin",
      label: "Next of kin country",
      filled: isNonEmpty(nok?.country),
    },
  ];

  if (role === "doctor" || role === "pharmacist" || role === "pharmacy_owner") {
    fields.push(
      {
        id: "professional_title",
        tab: "personal",
        label: "Professional title",
        filled: isNonEmpty(profile?.professional_title),
      },
      {
        id: "stamp",
        tab: "stamp",
        label: "Professional stamp",
        filled: isNonEmpty(profile?.doctor_logo_url ?? profile?.pharmacist_stamp_url),
      },
      {
        id: "signature",
        tab: "stamp",
        label: "Signature",
        filled: isNonEmpty(profile?.doctor_signature_url ?? profile?.pharmacist_signature_url),
      },
    );
  }

  return fields;
}

export function computeProfileCompletion(
  input: ProfileCompletionInput,
): ProfileCompletionResult {
  const role = (input.role ?? "patient").toLowerCase();
  const fields = role === "patient"
    ? patientFields(input)
    : professionalFields(input);

  const filledCount = fields.filter((f) => f.filled).length;
  const totalCount = fields.length;
  const percent = totalCount === 0
    ? 0
    : Math.round((filledCount / totalCount) * 100);

  return { percent, filledCount, totalCount, fields };
}
