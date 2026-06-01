import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { format } from "date-fns";
import { toast } from "@/components/ui/use-toast";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { patchAppProfile } from "@/services/profileApi";
import {
  isMedicalStaffRole,
  MEDICAL_PROFESSIONAL_TITLE_OPTIONS,
} from "@/lib/medicalProfessionalTitles";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * Slice 7b — profile edits persist to Neon via `PATCH /api/auth/profile`
 * (`auth.users`: full_name, date_of_birth). Email is display-only here.
 */

interface ProfileFormProps {
  initialData: {
    full_name: string;
    email: string;
    date_of_birth: Date | null;
    professional_title: string;
    allow_third_party_ocr: boolean;
  };
  userRole?: string | null;
  onCancel: () => void;
  /** Called after a successful save (e.g. exit edit mode). */
  onSaved?: () => void;
}

function toIsoDateOnly(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const ProfileForm = ({
  initialData,
  userRole,
  onCancel,
  onSaved,
}: ProfileFormProps) => {
  const [formData, setFormData] = useState(initialData);
  const queryClient = useQueryClient();
  const showProfessionalTitle = isMedicalStaffRole(userRole);
  const showOcrPreference = (userRole ?? "").toLowerCase() === "patient";

  const updateProfileMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      if (!data.date_of_birth) {
        throw new Error("Date of birth is required");
      }
      return patchAppProfile({
        full_name: data.full_name.trim(),
        date_of_birth: toIsoDateOnly(data.date_of_birth),
        ...(showProfessionalTitle
          ? {
            professional_title: data.professional_title.trim().length > 0
              ? data.professional_title
              : null,
          }
          : {}),
        ...(showOcrPreference
          ? { allow_third_party_ocr: Boolean(data.allow_third_party_ocr) }
          : {}),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast({
        title: "Profile updated",
        description: "Your changes have been saved.",
      });
      onSaved?.();
    },
    onError: (error: unknown) => {
      const message =
        error instanceof Error ? error.message : "Failed to update profile";
      toast({
        variant: "destructive",
        title: "Could not save profile",
        description: message,
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.date_of_birth) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Date of birth is required",
      });
      return;
    }
    updateProfileMutation.mutate(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="full_name">Full Name</Label>
        <Input
          id="full_name"
          value={formData.full_name}
          onChange={(e) =>
            setFormData((prev) => ({ ...prev, full_name: e.target.value }))
          }
          required
        />
      </div>
      {showProfessionalTitle ? (
        <div>
          <Label htmlFor="professional_title">Professional title</Label>
          <Select
            value={formData.professional_title || "none"}
            onValueChange={(value) =>
              setFormData((prev) => ({
                ...prev,
                professional_title: value === "none" ? "" : value,
              }))
            }
          >
            <SelectTrigger id="professional_title">
              <SelectValue placeholder="Select a title" />
            </SelectTrigger>
            <SelectContent>
              {MEDICAL_PROFESSIONAL_TITLE_OPTIONS.map((option) => (
                <SelectItem
                  key={option.value || "none"}
                  value={option.value || "none"}
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground mt-1">
            Shown to patients and pharmacies on prescriptions you issue.
          </p>
        </div>
      ) : null}
      {showOcrPreference ? (
        <div className="space-y-2 rounded-md border p-3">
          <Label htmlFor="allow_third_party_ocr">
            Allow automatic OCR analysis with external providers
          </Label>
          <div className="flex items-center gap-2">
            <input
              id="allow_third_party_ocr"
              type="checkbox"
              checked={Boolean(formData.allow_third_party_ocr)}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  allow_third_party_ocr: e.target.checked,
                }))}
            />
            <span className="text-sm text-muted-foreground">
              If disabled, Mediloop skips Google OCR providers and you can enter doctor email manually.
            </span>
          </div>
        </div>
      ) : null}
      <div>
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          value={formData.email}
          readOnly
          className="bg-muted cursor-not-allowed"
          aria-readonly="true"
        />
        <p className="text-xs text-muted-foreground mt-1">
          Email changes use the account security flow; contact support if you need to change it.
        </p>
      </div>
      <div>
        <Label>Date of Birth</Label>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                "w-full justify-start text-left font-normal",
                !formData.date_of_birth && "text-muted-foreground",
              )}
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {formData.date_of_birth ? (
                format(formData.date_of_birth, "PPP")
              ) : (
                <span>Pick a date</span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={formData.date_of_birth || undefined}
              onSelect={(date) =>
                setFormData((prev) => ({ ...prev, date_of_birth: date ?? null }))
              }
              disabled={(date) =>
                date > new Date() || date < new Date("1900-01-01")
              }
              initialFocus
            />
          </PopoverContent>
        </Popover>
      </div>
      <div className="flex space-x-2">
        <Button type="submit" disabled={updateProfileMutation.isPending}>
          {updateProfileMutation.isPending ? "Saving..." : "Save Changes"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
};
