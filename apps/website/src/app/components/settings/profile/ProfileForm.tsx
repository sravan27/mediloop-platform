import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Card } from "../../ui/card";
import { Calendar } from "../../ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover";
import { toast } from "sonner";
import { 
  Calendar as CalendarIcon, 
  Save, 
  X,
  User,
  Mail
} from "lucide-react";

interface ProfileFormProps {
  initialData: {
    full_name: string;
    email: string;
    date_of_birth: Date | null;
  };
  onCancel: () => void;
  profile: any;
}

export function ProfileForm({ initialData, onCancel, profile }: ProfileFormProps) {
  const [formData, setFormData] = useState(initialData);
  const [isSaving, setIsSaving] = useState(false);
  const queryClient = useQueryClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      const formatDate = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const updateData: any = {
        full_name: formData.full_name,
        date_of_birth: formData.date_of_birth ? formatDate(formData.date_of_birth) : null,
      };

      const { error } = await supabase
        .from('profiles')
        .update(updateData)
        .eq('id', user.id);

      if (error) throw error;

      await queryClient.invalidateQueries({ queryKey: ['profile'] });
      toast.success("Profile updated successfully");
      onCancel();
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error("Failed to update profile");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="bg-white rounded-3xl p-8 shadow-xl border border-gray-100">
      <div className="space-y-6">
        {/* Header */}
        <div className="pb-6 border-b border-gray-100">
          <h2 className="text-2xl text-gray-900 mb-1">Edit Personal Information</h2>
          <p className="text-sm text-gray-500">Update your profile details</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Full Name */}
            <div className="space-y-2">
              <Label htmlFor="full_name" className="text-xs uppercase tracking-wider text-gray-500">
                Full Name
              </Label>
              <Input
                id="full_name"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                placeholder="Enter your full name"
                className="rounded-lg h-11 text-base"
                required
              />
            </div>

            {/* Email (Read-only) */}
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs uppercase tracking-wider text-gray-500">
                Email Address
              </Label>
              <Input
                id="email"
                value={formData.email}
                disabled
                className="rounded-lg h-11 bg-gray-50 text-base"
              />
              <p className="text-xs text-gray-500">Email cannot be changed</p>
            </div>

            {/* Date of Birth */}
            <div className="space-y-2 md:col-span-2">
              <Label className="text-xs uppercase tracking-wider text-gray-500">
                Date of Birth
              </Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left rounded-lg h-11 text-base"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {formData.date_of_birth ? (
                      formData.date_of_birth.toLocaleDateString('en-US', { 
                        year: 'numeric', 
                        month: 'long', 
                        day: 'numeric' 
                      })
                    ) : (
                      <span className="text-gray-500">Pick a date</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 rounded-xl" align="start">
                  <Calendar
                    mode="single"
                    selected={formData.date_of_birth || undefined}
                    onSelect={(date) => setFormData({ ...formData, date_of_birth: date || null })}
                    disabled={(date) =>
                      date > new Date() || date < new Date("1900-01-01")
                    }
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-6 border-t border-gray-100">
            <Button
              type="submit"
              disabled={isSaving}
              className="flex-1 bg-teal-600 hover:bg-teal-700 text-white rounded-xl h-11"
            >
              <Save className="w-4 h-4 mr-2" />
              {isSaving ? "Saving..." : "Save Changes"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSaving}
              className="flex-1 rounded-xl h-11"
            >
              <X className="w-4 h-4 mr-2" />
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}
