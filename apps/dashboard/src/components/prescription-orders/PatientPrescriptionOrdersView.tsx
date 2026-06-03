import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import OrdersHeader from "@/components/dashboard/views/OrdersHeader";
import { PatientPrescriptionOrdersPanel } from "./PatientPrescriptionOrdersPanel";

const TABS = [
  { id: "orders" as const, label: "Orders" },
  { id: "payments" as const, label: "Payments" },
];

const HEADERS = [
  "Order ID",
  "Date",
  "Status",
  "Amount",
  "Action",
];

export function PatientPrescriptionOrdersView({
  activeTab,
  onTabChange,
}: {
  activeTab: "orders" | "payments";
  onTabChange: (tab: "orders" | "payments") => void;
}) {
  return (
    <div className="space-y-6">
      <OrdersHeader
        headerText={activeTab === "payments" ? "Payment due" : "My orders"}
        descriptionText={
          activeTab === "payments"
            ? "Review prepared items and complete payment for pharmacy orders."
            : "Track prescription orders prepared by your pharmacy."
        }
      />
      <Tabs
        value={activeTab}
        onValueChange={(v) => onTabChange(v as "orders" | "payments")}
      >
        <TabsList>
          {TABS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((tab) => (
          <TabsContent key={tab.id} value={tab.id} className="mt-4">
            <div className="bg-white shadow rounded-lg">
              <h2 className="text-xl font-semibold p-4 border-b">
                {tab.id === "payments" ? "Awaiting payment" : "Prescription orders"}
              </h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    {HEADERS.map((header, index) => (
                      <TableHead
                        key={header}
                        className={index === HEADERS.length - 1 ? "text-right" : ""}
                      >
                        {header}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <PatientPrescriptionOrdersPanel activeTab={tab.id} />
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
