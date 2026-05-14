/**
 * Slice 9d — Doctor workplace selection rewritten for the
 * Neon-backed `/api/me/workplaces` API.
 *
 * The legacy version of this screen let a doctor browse every
 * workplace in the system and self-add themselves to it. That model
 * came from a Supabase table (`workplaces`) that doesn't exist in
 * Neon and an invitation-less data model that we've moved away from.
 *
 * In the new model:
 *   - You see ONLY the workplaces you belong to (your cabinet/clinic
 *     plus anywhere you've accepted an invitation).
 *   - You can set any of them as your primary workplace.
 *   - You can leave any non-personal-health workplace; the backend
 *     refuses if it's your last remaining one.
 *   - You join new workplaces by accepting an invitation — the UI
 *     shows a callout instead of an "add workplace" picker.
 */

import React, { useEffect, useState } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";
import { Loader2, Trash2 } from "lucide-react";
import {
  fetchDoctorWorkplaces,
  removeDoctorWorkplace,
  updatePrimaryWorkplace,
} from "@/services/workplaceService";
import { Workplace, WorkplaceType } from "@/types/workplace";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const workplaceTypeLabels: Record<WorkplaceType, string> = {
  cabinet: "Cabinet",
  clinic: "Clinic",
  hospital: "Hospital",
  pharmacy: "Pharmacy",
  other: "Other",
};

const DoctorWorkplaceSelection = () => {
  const { user } = useAuth();
  const [userWorkplaces, setUserWorkplaces] = useState<
    Array<Workplace & { membership_id?: string }>
  >([]);
  const [selectedWorkplaceId, setSelectedWorkplaceId] = useState<string | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);
  const [workplaceToRemove, setWorkplaceToRemove] = useState<
    Workplace | null
  >(null);

  useEffect(() => {
    fetchWorkplacesData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const fetchWorkplacesData = async () => {
    if (!user?.id) return;

    try {
      setIsLoading(true);
      const doctorWorkplaces = await fetchDoctorWorkplaces(user.id);
      setUserWorkplaces(doctorWorkplaces);

      const primaryWorkplace = doctorWorkplaces.find((w) => w.is_primary);
      if (primaryWorkplace) {
        setSelectedWorkplaceId(primaryWorkplace.id);
      } else if (doctorWorkplaces.length > 0) {
        setSelectedWorkplaceId(doctorWorkplaces[0].id);
      } else {
        setSelectedWorkplaceId(null);
      }
    } catch (error) {
      console.error("Error fetching workplaces:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Could not load workplaces.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrimaryWorkplaceChange = async (workplaceId: string) => {
    if (!user?.id) return;
    try {
      setIsSaving(true);
      setSelectedWorkplaceId(workplaceId);
      const success = await updatePrimaryWorkplace(user.id, workplaceId);
      if (!success) throw new Error("Failed to update primary workplace");
      await fetchWorkplacesData();
      toast({
        title: "Success",
        description: "Primary workplace updated successfully.",
      });
    } catch (error) {
      console.error("Error updating primary workplace:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to update workplace.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveWorkplace = async () => {
    if (!user?.id || !workplaceToRemove) return;
    try {
      setIsSaving(true);
      await removeDoctorWorkplace(user.id, workplaceToRemove.id);
      await fetchWorkplacesData();
      toast({
        title: "Success",
        description: "You have left this workplace.",
      });
      setRemoveDialogOpen(false);
      setWorkplaceToRemove(null);
    } catch (error: unknown) {
      console.error("Error leaving workplace:", error);
      const message = error instanceof Error
        ? error.message
        : "Failed to leave workplace.";
      toast({
        variant: "destructive",
        title: "Error",
        description: message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const getWorkplaceTypeDisplay = (workplace: Workplace) => {
    if (!workplace.workplace_type) return null;
    const typeLabel =
      workplaceTypeLabels[workplace.workplace_type as WorkplaceType] ??
        workplace.workplace_type;
    return (
      <Badge variant="outline" className="ml-2">
        {typeLabel}
      </Badge>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Workplaces</CardTitle>
        <CardDescription>
          Manage where you practice. You can make any workplace your primary,
          or leave one you no longer work at. To join a new workplace, ask
          its admin to invite you by email.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center p-4">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Primary Workplace
              </label>
              <Select
                value={selectedWorkplaceId || ""}
                onValueChange={handlePrimaryWorkplaceChange}
                disabled={isSaving || userWorkplaces.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a workplace" />
                </SelectTrigger>
                <SelectContent>
                  {userWorkplaces.length > 0 ? (
                    userWorkplaces.map((workplace) => (
                      <SelectItem key={workplace.id} value={workplace.id}>
                        {workplace.name}
                        {workplace.is_primary && (
                          <span className="text-xs text-muted-foreground">
                            {" "}— primary
                          </span>
                        )}
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="none" disabled>
                      No workplaces available
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              {selectedWorkplaceId && (
                <p className="text-sm text-muted-foreground">
                  Your primary workplace appears on your prescriptions and
                  patient documents.
                </p>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-medium">Your Workplaces</h3>
              {userWorkplaces.length === 0 && (
                <div className="p-8 text-center border rounded-md border-dashed">
                  <p className="text-sm text-muted-foreground">
                    You don't belong to any workplace yet. Ask a clinic admin
                    to invite you by email.
                  </p>
                </div>
              )}
              <div className="grid gap-3">
                {userWorkplaces.map((workplace) => (
                  <div
                    key={workplace.id}
                    className="p-3 border rounded-lg flex justify-between items-center"
                  >
                    <div>
                      <div className="font-medium flex items-center">
                        {workplace.name}
                        {workplace.is_primary && (
                          <Badge variant="secondary" className="ml-2">
                            Primary
                          </Badge>
                        )}
                        {getWorkplaceTypeDisplay(workplace)}
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      {!workplace.is_primary && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setWorkplaceToRemove(workplace);
                            setRemoveDialogOpen(true);
                          }}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50"
                          aria-label={`Leave ${workplace.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <Dialog open={removeDialogOpen} onOpenChange={setRemoveDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Leave Workplace</DialogTitle>
              <DialogDescription>
                Are you sure you want to leave this workplace? Your existing
                appointments stay scheduled, but you won't be able to book
                new ones for this workplace.
              </DialogDescription>
            </DialogHeader>

            {workplaceToRemove && (
              <div className="py-4">
                <div className="p-3 border rounded-lg">
                  <div className="font-medium">{workplaceToRemove.name}</div>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setRemoveDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleRemoveWorkplace}
                disabled={isSaving}
              >
                {isSaving
                  ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Leaving…
                    </>
                  )
                  : "Leave Workplace"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

export default DoctorWorkplaceSelection;
