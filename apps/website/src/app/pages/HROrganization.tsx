import { HRHeader } from "../components/HRHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { useEffect, useState } from "react";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { Building2, Plus, Users } from "lucide-react";
import { useHRAPI } from "../hooks/useHRAPI";
import { toast } from "sonner";

export function HROrganization() {
  const { user, isAuthenticated } = useAuth();
  const api = useHRAPI();
  const [organization, setOrganization] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [dialogType, setDialogType] = useState<'group' | 'division' | 'department' | 'team'>('team');
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }

    const roles = user?.roles || [];
    if (!roles.includes('hr') && !roles.includes('superadmin')) {
      window.location.href = '#/';
      return;
    }

    fetchOrganization();
  }, [isAuthenticated]);

  const fetchOrganization = async () => {
    try {
      setLoading(true);
      const data = await api.fetchOrganization();
      setOrganization(data);
    } catch (error) {
      console.error('Error fetching organization:', error);
      toast.error('Failed to load organization');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!name) {
      toast.error('Please enter a name');
      return;
    }
    
    try {
      if (dialogType === 'team') {
        await api.createTeam({ name, description });
      } else {
        const updated = { ...organization };
        if (!updated[`${dialogType}s`]) updated[`${dialogType}s`] = [];
        updated[`${dialogType}s`].push({ id: crypto.randomUUID(), name, description });
        await api.updateOrganization(updated);
      }
      
      toast.success(`${dialogType.charAt(0).toUpperCase() + dialogType.slice(1)} created successfully`);
      setShowDialog(false);
      fetchOrganization();
      setName("");
      setDescription("");
    } catch (error) {
      console.error('Error creating:', error);
      toast.error('Failed to create');
    }
  };

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-teal-50/30 to-blue-50/30">
      <HRHeader />

      <main className="flex-1 max-w-[1400px] mx-auto w-full px-4 lg:px-6 py-12">
        <div className="mb-8">
          <h1 className="text-4xl text-gray-900 mb-2">Organization Structure</h1>
          <p className="text-lg text-gray-600">
            Manage your company's organizational hierarchy
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Groups */}
            <Card className="p-6 bg-white border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg text-gray-900">Groups</h3>
                <Button 
                  size="sm" 
                  variant="ghost"
                  onClick={() => {
                    setDialogType('group');
                    setShowDialog(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <div className="space-y-2">
                {organization?.groups?.length === 0 && (
                  <p className="text-sm text-gray-500">No groups yet</p>
                )}
                {organization?.groups?.map((item: any) => (
                  <div key={item.id} className="p-2 bg-gray-50 rounded text-sm">
                    {item.name}
                  </div>
                ))}
              </div>
            </Card>

            {/* Divisions */}
            <Card className="p-6 bg-white border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg text-gray-900">Divisions</h3>
                <Button 
                  size="sm" 
                  variant="ghost"
                  onClick={() => {
                    setDialogType('division');
                    setShowDialog(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <div className="space-y-2">
                {organization?.divisions?.length === 0 && (
                  <p className="text-sm text-gray-500">No divisions yet</p>
                )}
                {organization?.divisions?.map((item: any) => (
                  <div key={item.id} className="p-2 bg-gray-50 rounded text-sm">
                    {item.name}
                  </div>
                ))}
              </div>
            </Card>

            {/* Departments */}
            <Card className="p-6 bg-white border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg text-gray-900">Departments</h3>
                <Button 
                  size="sm" 
                  variant="ghost"
                  onClick={() => {
                    setDialogType('department');
                    setShowDialog(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <div className="space-y-2">
                {organization?.departments?.length === 0 && (
                  <p className="text-sm text-gray-500">No departments yet</p>
                )}
                {organization?.departments?.map((item: any) => (
                  <div key={item.id} className="p-2 bg-gray-50 rounded text-sm">
                    {item.name}
                  </div>
                ))}
              </div>
            </Card>

            {/* Teams */}
            <Card className="p-6 bg-white border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg text-gray-900">Teams</h3>
                <Button 
                  size="sm" 
                  variant="ghost"
                  onClick={() => {
                    setDialogType('team');
                    setShowDialog(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <div className="space-y-2">
                {organization?.teams?.length === 0 && (
                  <p className="text-sm text-gray-500">No teams yet</p>
                )}
                {organization?.teams?.map((item: any) => (
                  <div key={item.id} className="p-2 bg-gray-50 rounded text-sm">
                    {item.name}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
      </main>

      {/* Create Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create {dialogType.charAt(0).toUpperCase() + dialogType.slice(1)}</DialogTitle>
            <DialogDescription>
              Add a new {dialogType} to your organization
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`Enter ${dialogType} name`}
              />
            </div>
            <div className="space-y-2">
              <Label>Description (optional)</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter description"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button onClick={handleCreate} className="bg-teal-600 hover:bg-teal-700">
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}
