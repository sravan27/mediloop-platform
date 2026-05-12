import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "@/components/ui/use-toast";
import { authClientV2 } from "@/lib/authClientV2";

/**
 * Slice 8 — Supabase → Neon migration of account deletion.
 *
 * The legacy implementation chained:
 *   1. `supabase.auth.getUser()`
 *   2. `supabase.from('profiles').delete()`
 *   3. `supabase.auth.admin.deleteUser(user.id)`  ← needs service-role key,
 *      so this would have been a 403 from any browser even when Supabase
 *      was alive. After the project was decommissioned, the call also
 *      threw `ERR_NAME_NOT_RESOLVED`.
 *   4. `supabase.auth.signOut()`
 *
 * The replacement is a single `DELETE /api/auth/me` (see
 * `backend/modules/auth/routes/accountManagement.ts`):
 *   - JWT-protected.
 *   - Soft-deletes the user via `auth.users.status = 'deleted'` (server side
 *     only; the browser never had the right credentials to do this anyway).
 *   - Revokes all of the user's refresh tokens.
 * `authClientV2.deleteAccount` then clears local storage so the (now revoked)
 * JWT can't keep hydrating a session in this tab.
 */
const AccountDeletion = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const navigate = useNavigate();

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      await authClientV2.deleteAccount();

      toast({
        title: "Account deleted",
        description: "Your account has been deleted. We're sorry to see you go.",
      });

      navigate("/", { replace: true });
    } catch (error: unknown) {
      console.error("Error deleting account:", error);
      const message =
        error instanceof Error ? error.message : "Failed to delete account";
      toast({
        variant: "destructive",
        title: "Could not delete account",
        description: message,
      });
    } finally {
      setIsDeleting(false);
      setIsOpen(false);
    }
  };

  return (
    <div className="text-left">
      <p className="mb-4 text-sm text-gray-600">
        Once you delete your account, there is no going back. Please be certain.
      </p>
      <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">Delete Account</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete your
              account and remove your data from our servers.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAccount}
              className="bg-red-500 hover:bg-red-600"
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete Account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AccountDeletion;
