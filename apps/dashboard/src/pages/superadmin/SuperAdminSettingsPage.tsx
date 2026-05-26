import SettingsView from "@/components/dashboard/views/SettingsView";

export default function SuperAdminSettingsPage() {
  return (
    <div className="container max-w-5xl px-4 py-6">
      <SettingsView userRole="superadmin" />
    </div>
  );
}
