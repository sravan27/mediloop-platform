import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { DeliveryPolicyBanner } from "@/components/delivery/DeliveryPolicyBanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  addDeliveryDriver,
  listDeliveryDrivers,
  updateDeliveryDriver,
} from "@/services/deliveryApi";
import { useAuth } from "@/hooks/auth/useAuth";

export default function DeliveryDriversPage() {
  const { userRole } = useAuth();
  const canManage =
    userRole === "delivery_admin" || userRole === "delivery_dispatcher";
  const queryClient = useQueryClient();
  const [email, setEmail] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["delivery-drivers"],
    queryFn: listDeliveryDrivers,
  });

  const addMutation = useMutation({
    mutationFn: () => addDeliveryDriver({ email, displayName }),
    onSuccess: () => {
      setEmail("");
      setDisplayName("");
      void queryClient.invalidateQueries({ queryKey: ["delivery-drivers"] });
    },
  });

  if (isLoading) return <LoadingPanel label="Loading drivers…" />;
  if (isError) {
    return <ErrorPanel error={error} onRetry={() => void refetch()} />;
  }

  const items = data?.items ?? [];

  return (
    <div className="space-y-4" data-testid="delivery-drivers-page">
      <DeliveryPolicyBanner />
      <Card>
        <CardHeader>
          <CardTitle>Drivers / couriers</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Handling ack</TableHead>
                {canManage ? <TableHead /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((c) => (
                <TableRow key={c.userId}>
                  <TableCell>{c.displayName}</TableCell>
                  <TableCell>{c.status}</TableCell>
                  <TableCell>
                    {c.handlingAcknowledged ? "Yes" : "Pending"}
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      {c.status === "active" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            updateDeliveryDriver(c.userId, {
                              status: "suspended",
                            }).then(() =>
                              queryClient.invalidateQueries({
                                queryKey: ["delivery-drivers"],
                              })
                            )
                          }
                        >
                          Suspend
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            updateDeliveryDriver(c.userId, { status: "active" })
                              .then(() =>
                                queryClient.invalidateQueries({
                                  queryKey: ["delivery-drivers"],
                                })
                              )
                          }
                        >
                          Activate
                        </Button>
                      )}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Add courier</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Input
              placeholder="Mediloop user email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              placeholder="Display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <Button
              type="button"
              disabled={addMutation.isPending || !email || !displayName}
              onClick={() => addMutation.mutate()}
            >
              Add
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
