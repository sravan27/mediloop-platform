import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PasswordChange from "@/components/settings/PasswordChange";
import AccountDeletion from "@/components/settings/AccountDeletion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfessionalVerificationSettings } from "@/components/settings/profile/ProfessionalVerificationSettings";

const SETTINGS_TAB_KEY = "settingsTab";
const professionalTabValue = "professional";
const accountTabValue = "account";

interface DoctorPharmacistSettingsTabsProps {
  userRole: "doctor" | "pharmacist";
  activeTab: string;
  setTab: (value: string) => void;
}

/**
 * Doctor/pharmacist settings shell: scrolls to `#professional-*` when Professional tab is active.
 */
export function DoctorPharmacistSettingsTabs({
  userRole,
  activeTab,
  setTab,
}: DoctorPharmacistSettingsTabsProps) {
  const location = useLocation();

  useEffect(() => {
    if (activeTab !== professionalTabValue) return;
    const id = location.hash.replace(/^#/, "");
    if (!id) return;
    const t = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(t);
  }, [activeTab, location.hash]);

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

  const professional = (
    <ProfessionalVerificationSettings role={userRole === "doctor" ? "doctor" : "pharmacist"} />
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

export { SETTINGS_TAB_KEY, professionalTabValue, accountTabValue };
