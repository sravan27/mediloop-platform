import React, { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import PasswordChange from "@/components/settings/PasswordChange";
import AccountDeletion from "@/components/settings/AccountDeletion";
import { PatientRefillReminderSettings } from "@/components/settings/PatientRefillReminderSettings";
import {
  DoctorPharmacistSettingsTabs,
  SETTINGS_TAB_KEY,
  professionalTabValue,
  accountTabValue,
} from "@/components/dashboard/views/DoctorPharmacistSettingsTabs";

interface SettingsViewProps {
  userRole: string | null;
}

function useSettingsTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get(SETTINGS_TAB_KEY);
  const activeTab =
    raw === professionalTabValue ? professionalTabValue : accountTabValue;

  const setTab = useCallback(
    (value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value === accountTabValue) {
            next.delete(SETTINGS_TAB_KEY);
          } else if (value === professionalTabValue) {
            next.set(SETTINGS_TAB_KEY, professionalTabValue);
          } else {
            next.delete(SETTINGS_TAB_KEY);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return { activeTab, setTab };
}

const SettingsView: React.FC<SettingsViewProps> = ({ userRole }) => {
  const { activeTab, setTab } = useSettingsTab();

  const accountCards = (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-left">Password</CardTitle>
        </CardHeader>
        <CardContent>
          <PasswordChange />
        </CardContent>
      </Card>
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-left text-destructive">Danger zone</CardTitle>
        </CardHeader>
        <CardContent>
          <AccountDeletion />
        </CardContent>
      </Card>
    </div>
  );

  const superAdminExtra = (
    <Card>
      <CardHeader>
        <CardTitle className="text-left">System</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="p-4 bg-purple-50 rounded-md">
          <p className="text-sm text-purple-700">
            Configure global platform settings and permissions.
          </p>
        </div>
      </CardContent>
    </Card>
  );

  if (userRole === "doctor" || userRole === "pharmacist") {
    return (
      <DoctorPharmacistSettingsTabs
        userRole={userRole}
        activeTab={activeTab}
        setTab={setTab}
      />
    );
  }

  if (userRole === "superadmin") {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold tracking-tight text-left">Settings</h1>
        <div className="space-y-6">
          {accountCards}
          {superAdminExtra}
        </div>
      </div>
    );
  }

  // patient: account + refill reminder preferences
  if (userRole === "patient") {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold tracking-tight text-left">Settings</h1>
        <PatientRefillReminderSettings />
        {accountCards}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight text-left">Settings</h1>
      {accountCards}
    </div>
  );
};

export default SettingsView;
