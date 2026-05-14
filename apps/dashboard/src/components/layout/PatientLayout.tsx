
import React, { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { isMessagesSection } from "@/utils/dashboard/messagesRoute";
import PatientSidebar from "../sidebar/PatientSidebar";
import UnifiedHeader from "./UnifiedHeader";

interface PatientLayoutProps {
  children: ReactNode;
  hideHeader?: boolean;
}

const PatientLayout = ({ children, hideHeader = false }: PatientLayoutProps) => {
  const [searchParams] = useSearchParams();
  const messagesShell = isMessagesSection(searchParams);

  return (
    <div className="flex h-screen w-full overflow-hidden">
      {/* Left section - Sidebar */}
      <aside className="w-64 h-full shrink-0 border-r">
        <PatientSidebar />
      </aside>
      
      {/* Right section - Contains header and content area */}
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Header spans the entire width of this section */}
        {!hideHeader && <UnifiedHeader />}
        
        {/* Main content area */}
        <main
          className={cn(
            "flex min-h-0 flex-1 flex-col",
            messagesShell
              ? "overflow-hidden py-0 px-0"
              : "overflow-auto py-6 px-4 md:px-0",
          )}
        >
          {messagesShell ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
};

export default PatientLayout;
