import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/use-toast";
import { NextOfKin, RelationType } from "./types";
import { NextOfKinForm } from "./nextofkin/NextOfKinForm";
import { NextOfKinList } from "./nextofkin/NextOfKinList";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import {
  deleteNextOfKinContactApi,
  fetchNextOfKinContactsApi,
  patchNextOfKinContactApi,
  postNextOfKinContactApi,
} from "@/services/clinicalApi";

const NextOfKinManagement = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingKin, setEditingKin] = useState<NextOfKin | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();

  const { data: contacts, isLoading, isError, error } = useQuery({
    queryKey: ["next-of-kin", user?.id],
    queryFn: async () => {
      if (!getAccessToken()) {
        throw new Error("Missing session. Please sign in again.");
      }
      const rows = await fetchNextOfKinContactsApi();
      return rows.map((record) => ({
        ...record,
        relation: record.relation as RelationType,
      })) as NextOfKin[];
    },
    enabled: Boolean(user?.id && getAccessToken()),
  });

  const addKinMutation = useMutation({
    mutationFn: async (
      kin: Omit<NextOfKin, "id" | "user_id" | "created_at" | "updated_at">,
    ) => {
      if (!getAccessToken()) {
        throw new Error("Missing session. Please sign in again.");
      }
      await postNextOfKinContactApi({
        full_name: kin.full_name,
        phone_number: kin.phone_number,
        relation: kin.relation,
        street: kin.street,
        city: kin.city,
        postal_code: kin.postal_code,
        country: kin.country,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["next-of-kin"] });
      toast({
        title: "Contact added",
        description: "Next of kin contact has been added successfully.",
      });
      closeDialog();
    },
    onError: (error: unknown) => {
      console.error("Error adding next of kin:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to add next of kin contact.",
      });
    },
  });

  const updateKinMutation = useMutation({
    mutationFn: async (kin: Partial<NextOfKin> & { id: string }) => {
      if (!getAccessToken()) {
        throw new Error("Missing session. Please sign in again.");
      }
      await patchNextOfKinContactApi(kin.id, {
        full_name: kin.full_name ?? "",
        phone_number: kin.phone_number ?? "",
        relation: kin.relation ?? "other",
        street: kin.street ?? "",
        city: kin.city ?? "",
        postal_code: kin.postal_code ?? "",
        country: kin.country ?? "",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["next-of-kin"] });
      toast({
        title: "Contact updated",
        description: "Next of kin contact has been updated successfully.",
      });
      closeDialog();
    },
    onError: (error: unknown) => {
      console.error("Error updating next of kin:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to update next of kin contact.",
      });
    },
  });

  const deleteKinMutation = useMutation({
    mutationFn: async (kinId: string) => {
      if (!getAccessToken()) {
        throw new Error("Missing session. Please sign in again.");
      }
      await deleteNextOfKinContactApi(kinId);
      return kinId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["next-of-kin"] });
      toast({
        title: "Contact deleted",
        description: "Next of kin contact has been deleted successfully.",
      });
      setPendingDeleteId(null);
    },
    onError: (error: unknown) => {
      console.error("Error deleting next of kin:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to delete next of kin contact.",
      });
    },
  });

  const handleAddKin = (
    data: Omit<NextOfKin, "id" | "user_id" | "created_at" | "updated_at">,
  ) => {
    addKinMutation.mutate(data);
  };

  const handleUpdateKin = (data: Partial<NextOfKin> & { id: string }) => {
    updateKinMutation.mutate(data);
  };

  const handleDeleteKin = (kinId: string) => {
    setPendingDeleteId(kinId);
  };

  const handleEditKin = (kin: NextOfKin) => {
    setEditingKin(kin);
    setIsDialogOpen(true);
  };

  const openAddDialog = () => {
    setEditingKin(null);
    setIsDialogOpen(true);
  };

  const closeDialog = () => {
    setIsDialogOpen(false);
    setEditingKin(null);
  };

  if (authLoading) {
    return (
      <div className="p-4 text-sm text-muted-foreground">Loading session…</div>
    );
  }

  if (!user?.id) {
    return <div>Please log in to manage next of kin.</div>;
  }

  if (!getAccessToken()) {
    return (
      <div className="rounded-md border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        Next of kin is stored on the Mediloop server. Sign in with your app account to view or edit
        contacts.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        {error instanceof Error ? error.message : "Could not load next of kin."}
      </div>
    );
  }

  const dialogTitle = editingKin ? "Edit Next of Kin Contact" : "Add Next of Kin Contact";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Next of Kin Contacts</CardTitle>
          <Button type="button" onClick={openAddDialog}>
            Add Contact
          </Button>
        </CardHeader>
        <CardContent>
          {contacts && contacts.length > 0 ? (
            <NextOfKinList
              contacts={contacts}
              onEdit={handleEditKin}
              onDelete={handleDeleteKin}
            />
          ) : (
            <div className="text-center p-6 text-muted-foreground">
              <p>No next of kin contacts added yet.</p>
              <p className="text-sm">Add a contact to help in case of emergency.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[600px] overflow-visible">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
          </DialogHeader>
          <NextOfKinForm
            initialData={editingKin || undefined}
            onSubmit={editingKin ? handleUpdateKin : handleAddKin}
            onCancel={closeDialog}
            isEditing={!!editingKin}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingDeleteId != null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this contact?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the next of kin entry from your profile. You can add them again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDeleteId) {
                  deleteKinMutation.mutate(pendingDeleteId);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default NextOfKinManagement;
