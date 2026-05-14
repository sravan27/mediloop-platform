import React from "react";
import NotificationsPage from "@/pages/Notifications";

interface NotificationsViewProps {
  userRole?: string;
}

const NotificationsView: React.FC<NotificationsViewProps> = () => (
  <div className="w-full max-w-none">
    <NotificationsPage />
  </div>
);

export default NotificationsView;