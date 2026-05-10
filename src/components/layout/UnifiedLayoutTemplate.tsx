
import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Sidebar from "@/components/sidebar/Sidebar";
import RoleDebugger from "@/components/user-menu/RoleDebugger";
import { CartProvider } from "@/providers/CartProvider";
import UnifiedHeader from "./UnifiedHeader";
import { Button } from "@/components/ui/button";
import { SidebarClose, SidebarOpen } from "lucide-react";
import { ActivityFeed } from "@/components/activity/ActivityFeed";
import { Advertisements } from "@/components/activity/Advertisements";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MessagesAboutPanel from "@/components/messages/MessagesAboutPanel";
import { cn } from "@/lib/utils";
import { chatAppHeaderIconButtonClass } from "@/lib/chatAppChrome";
import { OPEN_RIGHT_DRAWER_EVENT } from "@/lib/rightDrawerEvents";

interface UnifiedLayoutTemplateProps {
  children: React.ReactNode;
  hideHeader?: boolean;
}

const UnifiedLayoutTemplate: React.FC<UnifiedLayoutTemplateProps> = ({ 
  children,
  hideHeader = false 
}) => {
  const [searchParams] = useSearchParams();
  const messagesDrawer =
    searchParams.get("view") === "messages" ||
    searchParams.get("section") === "messages";

  const [isDrawerOpen, setIsDrawerOpen] = useState(true);
  const [activeDrawerTab, setActiveDrawerTab] = useState<string>("home");

  useEffect(() => {
    const open = () => setIsDrawerOpen(true);
    window.addEventListener(OPEN_RIGHT_DRAWER_EVENT, open);
    return () => window.removeEventListener(OPEN_RIGHT_DRAWER_EVENT, open);
  }, []);

  return (
    <CartProvider>
      <div className="flex min-h-screen bg-background">
        <RoleDebugger />
        <Sidebar />
        <div className="flex min-h-0 flex-1 flex-col">
          {!hideHeader && <UnifiedHeader />}
          
          <div className="flex min-h-0 flex-1 overflow-hidden relative">
            {/* Main content area */}
            <main
              className={cn(
                "flex-1 min-h-0 transition-all duration-300 hover-scroll main-content-scroll",
                isDrawerOpen ? "mr-[360px] xl:mr-[380px]" : "mr-0",
                messagesDrawer
                  ? "flex flex-col overflow-hidden overflow-x-hidden py-0 px-0"
                  : "overflow-auto py-4 md:py-6 px-4 md:px-0",
              )}
            >
              {messagesDrawer ? (
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
              ) : (
                children
              )}
            </main>
            
            {/* Drawer toggle button */}
            <Button
              variant="outline"
              size="icon"
              className={cn(
                chatAppHeaderIconButtonClass,
                "fixed right-0 top-20 z-50 hover:bg-muted/50",
              )}
              onClick={() => setIsDrawerOpen(!isDrawerOpen)}
            >
              {isDrawerOpen ? <SidebarClose className="h-4 w-4" /> : <SidebarOpen className="h-4 w-4" />}
            </Button>
            
            {/* Right drawer */}
            <div 
              className={`fixed inset-y-0 right-0 mt-16 w-[360px] xl:w-[380px] border-l bg-white shadow-md transition-transform duration-300 z-40 overflow-hidden ${isDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}
            >
              <div className="p-4 h-full overflow-y-auto">
                {messagesDrawer ? (
                  <MessagesAboutPanel />
                ) : (
                  <Tabs 
                    defaultValue="home" 
                    className="w-full" 
                    value={activeDrawerTab}
                    onValueChange={setActiveDrawerTab}
                  >
                    <TabsList className="grid grid-cols-2 mb-4">
                      <TabsTrigger value="home">Home</TabsTrigger>
                      <TabsTrigger value="activity">Activity</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="home" className="mt-0">
                      <Advertisements />
                    </TabsContent>
                    
                    <TabsContent value="activity" className="mt-0">
                      <ActivityFeed />
                    </TabsContent>
                  </Tabs>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </CartProvider>
  );
};

export default UnifiedLayoutTemplate;
