
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import DoctorSidebar from "@/components/sidebar/DoctorSidebar";
import { Button } from "@/components/ui/button";
import { Menu, X } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import UnifiedHeader from "./UnifiedHeader";
import { useAuth } from "@/hooks/auth/useAuth";
import { PERMISSIONS } from "@/config/permissions";
import { cn } from "@/lib/utils";
import { isMessagesSection } from "@/utils/dashboard/messagesRoute";

interface DoctorLayoutProps {
  children: React.ReactNode;
  hideHeader?: boolean;
}

const DoctorLayout = ({ children, hideHeader = false }: DoctorLayoutProps) => {
  const [searchParams] = useSearchParams();
  const messagesShell = isMessagesSection(searchParams);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const { hasPermission } = useAuth();

  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <div className="flex min-h-0 flex-1">
        {/* Desktop Sidebar */}
        <div className="hidden md:block">
          <DoctorSidebar 
            canPrescribe={hasPermission(PERMISSIONS.PRESCRIPTIONS.MANAGE)}
            canManageStaff={hasPermission(PERMISSIONS.ADMIN.MANAGE_USERS)}
            canViewPrescriptions={hasPermission(PERMISSIONS.PRESCRIPTIONS.VIEW)}
          />
        </div>

        {/* Mobile Sidebar */}
        <Sheet open={isSidebarOpen} onOpenChange={setIsSidebarOpen}>
          <SheetTrigger asChild className="md:hidden absolute top-20 left-4 z-50">
            <Button variant="ghost" size="icon">
              {isSidebarOpen ? <X /> : <Menu />}
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-[280px] mt-16">
            <DoctorSidebar 
              canPrescribe={hasPermission(PERMISSIONS.PRESCRIPTIONS.MANAGE)}
              canManageStaff={hasPermission(PERMISSIONS.ADMIN.MANAGE_USERS)}
              canViewPrescriptions={hasPermission(PERMISSIONS.PRESCRIPTIONS.VIEW)}
            />
          </SheetContent>
        </Sheet>

        {/* Main Content */}
        <div className="flex min-h-0 flex-1 flex-col">
          {!hideHeader && <UnifiedHeader />}
          <main
            className={cn(
              "flex min-h-0 flex-1 flex-col",
              messagesShell ? "overflow-hidden py-0 md:py-0 px-0" : "overflow-auto py-4 md:py-6 px-4 md:px-0",
            )}
          >
            {messagesShell ? (
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
            ) : (
              <ScrollArea className="h-full w-full">
                {children}
              </ScrollArea>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

export default DoctorLayout;
