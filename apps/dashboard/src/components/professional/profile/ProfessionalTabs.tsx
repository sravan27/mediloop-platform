
import React from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { User, Users, UserCog, FileSignature } from "lucide-react";

interface ProfessionalTabsProps {
  activeTab: string;
  onTabChange: (value: string) => void;
}

const ProfessionalTabs: React.FC<ProfessionalTabsProps> = ({
  activeTab,
  onTabChange,
}) => {
  return (
    <div className="flex justify-center mb-6">
      <TabsList className="grid w-full max-w-3xl grid-cols-2 gap-1 sm:grid-cols-4">
        <TabsTrigger
          value="profile"
          className="flex items-center justify-center"
          onClick={() => onTabChange("profile")}
          data-state={activeTab === "profile" ? "active" : "inactive"}
        >
          <User className="mr-2 h-4 w-4" />
          Profile
        </TabsTrigger>
        <TabsTrigger
          value="team"
          className="flex items-center justify-center"
          onClick={() => onTabChange("team")}
          data-state={activeTab === "team" ? "active" : "inactive"}
        >
          <Users className="mr-2 h-4 w-4" />
          Team
        </TabsTrigger>
        <TabsTrigger
          value="staff"
          className="flex items-center justify-center"
          onClick={() => onTabChange("staff")}
          data-state={activeTab === "staff" ? "active" : "inactive"}
        >
          <UserCog className="mr-2 h-4 w-4" />
          Staff
        </TabsTrigger>
        <TabsTrigger
          value="verification"
          className="flex items-center justify-center"
          onClick={() => onTabChange("verification")}
          data-state={activeTab === "verification" ? "active" : "inactive"}
        >
          <FileSignature className="mr-2 h-4 w-4" />
          Verification
        </TabsTrigger>
      </TabsList>
    </div>
  );
};

export default ProfessionalTabs;
