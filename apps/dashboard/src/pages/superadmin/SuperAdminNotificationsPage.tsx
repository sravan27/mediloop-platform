import NotificationsView from "@/components/dashboard/views/NotificationsView";

export default function SuperAdminNotificationsPage() {
  return (
    <div className="container max-w-5xl px-4 py-6">
      <NotificationsView userRole="superadmin" />
    </div>
  );
}
