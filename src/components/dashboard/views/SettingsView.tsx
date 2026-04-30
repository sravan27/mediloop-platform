import React, { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PasswordChange from "@/components/settings/PasswordChange";
import AccountDeletion from "@/components/settings/AccountDeletion";
import ProfessionalStampSignature from "@/components/settings/profile/ProfessionalStampSignature";
import { QualificationsSection } from "@/components/settings/profile/QualificationsSection";
import { UserRole } from "@/types/role";

interface SettingsViewProps {
  userRole: string | null;
}

const SETTINGS_TAB_KEY = "settingsTab";
const professionalTabValue = "professional";
const accountTabValue = "account";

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
    const professional = userRole === "doctor" ? (
      <div className="space-y-8">
        <p className="text-sm text-muted-foreground">
          Stamp, signature, and qualification documents used for verification and clinical
          workflows. Keep them up to date (LuxTrust and platform checks may require them).
        </p>
        <div>
          <h2 className="text-lg font-semibold mb-3">Stamp &amp; signature</h2>
          <ProfessionalStampSignature userRole={UserRole.Doctor} />
        </div>
        <div>
          <h2 className="text-lg font-semibold mb-3">Qualifications</h2>
          <QualificationsSection role="doctor" />
        </div>
      </div>
    ) : (
      <div className="space-y-8">
        <p className="text-sm text-muted-foreground">
          Business hours, delivery, and branch details are managed from your{" "}
          <strong>Pharmacy profile</strong> (sidebar). Below: stamp, signature, and
          qualification documents for verification and compliance.
        </p>
        <div>
          <h2 className="text-lg font-semibold mb-3">Stamp &amp; signature</h2>
          <ProfessionalStampSignature userRole={UserRole.Pharmacist} />
        </div>
        <div>
          <h2 className="text-lg font-semibold mb-3">Qualifications</h2>
          <QualificationsSection role="pharmacist" />
        </div>
      </div>
    );

    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold tracking-tight text-left">Settings</h1>
        <p className="text-muted-foreground text-left text-sm -mt-4 mb-2">
          Account security and professional verification are separated below.
        </p>

        <Tabs value={activeTab} onValueChange={setTab} className="w-full">
          <TabsList className="grid w-full max-w-md grid-cols-2 h-auto p-1">
            <TabsTrigger value={accountTabValue} className="text-sm sm:text-base">
              Account settings
            </TabsTrigger>
            <TabsTrigger value={professionalTabValue} className="text-sm sm:text-base">
              Professional settings
            </TabsTrigger>
          </TabsList>
          <TabsContent value={accountTabValue} className="mt-6 space-y-6">
            {accountCards}
          </TabsContent>
          <TabsContent value={professionalTabValue} className="mt-6">
            {professional}
          </TabsContent>
        </Tabs>
      </div>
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

  // patient and other roles: account only
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight text-left">Settings</h1>
      {accountCards}
    </div>
  );
};

export default SettingsView;
