import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Address, NextOfKin } from "@/components/settings/types";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import {
  computeProfileCompletion,
  type ProfileCompletionResult,
} from "@/lib/profile/profileCompletion";
import { fetchPatientDefaultPharmacyDisplay } from "@/lib/pharmacy/patientDefaultPharmacy";
import {
  fetchDoctorPatientConnectionsApi,
  fetchNextOfKinContactsApi,
  fetchPatientAddressesApi,
} from "@/services/clinicalApi";
import { fetchPatientPaymentMethodsApi } from "@/services/paymentMethodsApi";
import { fetchProfileForV2Jwt } from "@/hooks/auth/useProfileFetch";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";
import type { UserProfile } from "@/types/user";

async function loadProfile(): Promise<UserProfile | null> {
  const v2UserId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID);
  const v2Token =
    localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
    localStorage.getItem("auth_token");
  if (!v2UserId || !v2Token) return null;
  const r = await fetchProfileForV2Jwt(v2UserId, v2Token);
  return r.status === "ok" ? r.profile : null;
}

export function useProfileCompletion(userRole: string | null): {
  completion: ProfileCompletionResult;
  isLoading: boolean;
} {
  const { user, profile: authProfile } = useAuth();
  const userId = user?.id ?? authProfile?.id;
  const role = userRole ?? authProfile?.role ?? "patient";
  const hasToken = Boolean(getAccessToken());

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["profile"],
    queryFn: loadProfile,
    staleTime: 60_000,
  });

  const { data: addresses = [], isLoading: addressesLoading } = useQuery({
    queryKey: ["addresses", userId],
    queryFn: async (): Promise<Address[]> => {
      const rows = await fetchPatientAddressesApi();
      return rows as Address[];
    },
    enabled: Boolean(userId && hasToken),
  });

  const { data: nextOfKinContacts = [], isLoading: nokLoading } = useQuery({
    queryKey: ["next-of-kin", userId],
    queryFn: async (): Promise<NextOfKin[]> => {
      const rows = await fetchNextOfKinContactsApi();
      return rows as NextOfKin[];
    },
    enabled: Boolean(userId && hasToken),
  });

  const { data: defaultPharmacy, isLoading: pharmacyLoading } = useQuery({
    queryKey: ["defaultPharmacy", userId],
    queryFn: async () => {
      if (!userId) return null;
      return fetchPatientDefaultPharmacyDisplay(userId);
    },
    enabled: Boolean(userId && role === "patient"),
  });

  const { data: doctorConnections = [], isLoading: doctorLoading } = useQuery({
    queryKey: ["doctorConnections", userId],
    queryFn: async () => {
      const rows = await fetchDoctorPatientConnectionsApi();
      return rows.filter(
        (c) => c.status === "accepted" || c.status === "pending",
      );
    },
    enabled: Boolean(userId && hasToken && role === "patient"),
  });

  const { data: paymentMethods = [], isLoading: paymentLoading } = useQuery({
    queryKey: ["patient-payment-methods"],
    queryFn: fetchPatientPaymentMethodsApi,
    enabled: Boolean(userId && hasToken && role === "patient"),
  });

  const completion = useMemo(
    () =>
      computeProfileCompletion({
        role,
        profile: profile ?? authProfile ?? null,
        addresses,
        nextOfKinContacts,
        hasDefaultPharmacy: Boolean(defaultPharmacy?.id),
        hasDoctorConnection: doctorConnections.some((c) => c.status === "accepted"),
        hasPaymentMethod: paymentMethods.length > 0,
      }),
    [
      role,
      profile,
      authProfile,
      addresses,
      nextOfKinContacts,
      defaultPharmacy,
      doctorConnections,
      paymentMethods,
    ],
  );

  const isLoading = profileLoading ||
    (hasToken && (addressesLoading || nokLoading)) ||
    (role === "patient" &&
      (pharmacyLoading || doctorLoading || paymentLoading));

  return { completion, isLoading };
}
