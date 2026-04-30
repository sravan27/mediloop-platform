
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { LayoutGrid, List } from "lucide-react";
import DoctorList from "./DoctorList";

interface Doctor {
  id: string;
  full_name: string;
  city: string | null;
  license_number: string;
  coordinates?: { lat: number; lon: number } | null;
  source?: "database" | "overpass";
}

interface DoctorListSectionProps {
  doctors: Doctor[];
  isLoading: boolean;
  onConnect: (doctorId: string, source: "database" | "overpass") => void;
}

const DoctorListSection = ({
  doctors,
  isLoading,
  onConnect,
}: DoctorListSectionProps) => {
  const [viewMode, setViewMode] = useState<string>("list");
  const cityFromCoordinates = "nearby location";

  return (
    <div className="w-full flex flex-col gap-4">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h2 className="text-xl font-semibold">
          {isLoading
            ? "Finding doctors..."
            : doctors.length > 0
              ? `Found ${doctors.length} doctors`
              : "No doctors found"}
        </h2>

        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === "list" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("list")}
          >
            <List className="h-4 w-4 mr-1" />
            List
          </Button>
          <Button
            variant={viewMode === "card" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("card")}
          >
            <LayoutGrid className="h-4 w-4 mr-1" />
            Card
          </Button>
        </div>
      </div>

      <Tabs value={viewMode} onValueChange={setViewMode} className="w-full">
        <TabsList className="hidden">
          <TabsTrigger value="list">List</TabsTrigger>
          <TabsTrigger value="card">Card</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-0">
          <DoctorList
            doctors={doctors}
            isLoading={isLoading}
            onConnect={onConnect}
            searchCity={cityFromCoordinates}
            variant="list"
          />
        </TabsContent>

        <TabsContent value="card" className="mt-0">
          <DoctorList
            doctors={doctors}
            isLoading={isLoading}
            onConnect={onConnect}
            searchCity={cityFromCoordinates}
            variant="card"
          />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default DoctorListSection;
