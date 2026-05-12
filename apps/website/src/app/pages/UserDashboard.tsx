import { Header } from "../components/Header";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { useEffect, useState } from "react";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { 
  User, 
  Settings, 
  AlertTriangle, 
  Bell,
  CreditCard,
  ShoppingBag,
  Heart,
  FileText,
  Calendar
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/ui/dialog";

export function UserDashboard() {
  const { user, isAuthenticated, logout } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");
  
  // Account Settings
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }
  }, [isAuthenticated]);

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error("Passwords don't match");
      return;
    }
    
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    // TODO: Implement password change with Supabase
    toast.success("Password changed successfully");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "DELETE") {
      toast.error('Please type "DELETE" to confirm');
      return;
    }

    // TODO: Implement soft delete with Supabase
    toast.success("Account deletion scheduled. Your account will be archived for 6 months.");
    setDeleteConfirmText("");
    
    // Logout after deletion
    setTimeout(() => {
      logout();
    }, 2000);
  };

  const handleDeleteRoleData = async (role: string) => {
    // TODO: Implement role-specific data deletion with Supabase
    toast.success(`Data for ${role} role deleted successfully`);
  };

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-teal-50/30 to-blue-50/30">
      <Header />

      <main className="flex-1 max-w-7xl mx-auto w-full px-6 lg:px-8 py-12">
        {/* Welcome Section */}
        <div className="mb-8">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-teal-500 to-blue-600 flex items-center justify-center text-white text-2xl">
              {user?.name?.[0]?.toUpperCase() || 'U'}
            </div>
            <div>
              <h1 className="text-4xl text-gray-900">Welcome back, {user?.name}!</h1>
              <p className="text-lg text-gray-600">{user?.email}</p>
            </div>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 bg-white p-2 rounded-xl mb-8">
            <TabsTrigger value="overview" className="data-[state=active]:bg-teal-100 data-[state=active]:text-teal-700">
              <User className="w-4 h-4 mr-2" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="orders" className="data-[state=active]:bg-teal-100 data-[state=active]:text-teal-700">
              <ShoppingBag className="w-4 h-4 mr-2" />
              Orders
            </TabsTrigger>
            <TabsTrigger value="appointments" className="data-[state=active]:bg-teal-100 data-[state=active]:text-teal-700">
              <Calendar className="w-4 h-4 mr-2" />
              Appointments
            </TabsTrigger>
            <TabsTrigger value="prescriptions" className="data-[state=active]:bg-teal-100 data-[state=active]:text-teal-700">
              <FileText className="w-4 h-4 mr-2" />
              Prescriptions
            </TabsTrigger>
            <TabsTrigger value="settings" className="data-[state=active]:bg-teal-100 data-[state=active]:text-teal-700">
              <Settings className="w-4 h-4 mr-2" />
              Settings
            </TabsTrigger>
            <TabsTrigger value="notifications" className="data-[state=active]:bg-teal-100 data-[state=active]:text-teal-700">
              <Bell className="w-4 h-4 mr-2" />
              Notifications
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div className="relative bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition-all duration-500 hover:-translate-y-2 border border-gray-100">
                <div className="p-3 bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl mb-6 w-16 h-16 flex items-center justify-center text-white shadow-lg">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="text-3xl text-gray-900 mb-2">0</h3>
                <p className="text-sm text-gray-600">Recent Orders</p>
              </div>

              <div className="relative bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition-all duration-500 hover:-translate-y-2 border border-gray-100">
                <div className="p-3 bg-gradient-to-br from-teal-500 to-teal-600 rounded-2xl mb-6 w-16 h-16 flex items-center justify-center text-white shadow-lg">
                  <Calendar className="w-8 h-8" />
                </div>
                <h3 className="text-3xl text-gray-900 mb-2">0</h3>
                <p className="text-sm text-gray-600">Upcoming Appointments</p>
              </div>

              <div className="relative bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition-all duration-500 hover:-translate-y-2 border border-gray-100">
                <div className="p-3 bg-gradient-to-br from-purple-500 to-purple-600 rounded-2xl mb-6 w-16 h-16 flex items-center justify-center text-white shadow-lg">
                  <FileText className="w-8 h-8" />
                </div>
                <h3 className="text-3xl text-gray-900 mb-2">0</h3>
                <p className="text-sm text-gray-600">Active Prescriptions</p>
              </div>
            </div>

            {/* Quick Actions */}
            <Card className="p-6 bg-white border-gray-200">
              <h2 className="text-2xl text-gray-900 mb-6">Quick Actions</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Button 
                  className="bg-teal-600 hover:bg-teal-700 h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => window.location.href = '#/teleconsultations'}
                >
                  <Calendar className="w-6 h-6" />
                  <span>Book Consultation</span>
                </Button>
                <Button 
                  className="bg-blue-600 hover:bg-blue-700 h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => window.location.href = '#/products'}
                >
                  <ShoppingBag className="w-6 h-6" />
                  <span>Browse Products</span>
                </Button>
                <Button 
                  className="bg-purple-600 hover:bg-purple-700 h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => window.location.href = '#/prescriptions'}
                >
                  <FileText className="w-6 h-6" />
                  <span>Upload Prescription</span>
                </Button>
                <Button 
                  className="bg-pink-600 hover:bg-pink-700 h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => window.location.href = '#/rewards'}
                >
                  <Heart className="w-6 h-6" />
                  <span>View Rewards</span>
                </Button>
              </div>
            </Card>
          </TabsContent>

          {/* Orders Tab */}
          <TabsContent value="orders">
            <Card className="p-12 text-center bg-white border-gray-200">
              <ShoppingBag className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-xl text-gray-900 mb-2">No orders yet</h3>
              <p className="text-gray-600 mb-6">Start shopping to see your order history here</p>
              <Button 
                className="bg-teal-600 hover:bg-teal-700"
                onClick={() => window.location.href = '#/products'}
              >
                Browse Products
              </Button>
            </Card>
          </TabsContent>

          {/* Appointments Tab */}
          <TabsContent value="appointments">
            <Card className="p-12 text-center bg-white border-gray-200">
              <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-xl text-gray-900 mb-2">No appointments scheduled</h3>
              <p className="text-gray-600 mb-6">Book a teleconsultation with a healthcare provider</p>
              <Button 
                className="bg-teal-600 hover:bg-teal-700"
                onClick={() => window.location.href = '#/teleconsultations'}
              >
                Book Consultation
              </Button>
            </Card>
          </TabsContent>

          {/* Prescriptions Tab */}
          <TabsContent value="prescriptions">
            <Card className="p-12 text-center bg-white border-gray-200">
              <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-xl text-gray-900 mb-2">No prescriptions</h3>
              <p className="text-gray-600 mb-6">Upload your prescriptions to manage medications</p>
              <Button 
                className="bg-teal-600 hover:bg-teal-700"
                onClick={() => window.location.href = '#/prescriptions'}
              >
                Upload Prescription
              </Button>
            </Card>
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings" className="space-y-6">
            {/* Account Security */}
            <Card className="p-6 bg-white border-gray-200">
              <h3 className="text-xl text-gray-900 mb-6">Account Security</h3>
              
              <div className="space-y-4">
                <div>
                  <Label htmlFor="current-password">Current Password</Label>
                  <Input
                    id="current-password"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                  />
                </div>
                
                <div>
                  <Label htmlFor="new-password">New Password</Label>
                  <Input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                  />
                </div>
                
                <div>
                  <Label htmlFor="confirm-password">Confirm New Password</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                  />
                </div>
                
                <Button 
                  onClick={handleChangePassword}
                  className="bg-teal-600 hover:bg-teal-700 text-white"
                >
                  Change Password
                </Button>
              </div>
            </Card>

            {/* Role-Specific Data Management */}
            <Card className="p-6 bg-white border-gray-200">
              <h3 className="text-xl text-gray-900 mb-4">Manage Your Roles</h3>
              <p className="text-gray-600 mb-6">
                You can delete data associated with specific roles. If you delete your last role, your entire account will be deleted.
              </p>
              
              <div className="space-y-4">
                {user?.roles?.includes('patient') && (
                  <div className="border border-blue-200 bg-blue-50 rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">Patient Data</h4>
                        <p className="text-sm text-gray-600">
                          Includes appointments, prescriptions, orders, and health records
                        </p>
                      </div>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDeleteRoleData('patient')}
                      >
                        Delete Patient Data
                      </Button>
                    </div>
                  </div>
                )}

                {user?.roles?.includes('doctor') && (
                  <div className="border border-green-200 bg-green-50 rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">Doctor Data</h4>
                        <p className="text-sm text-gray-600">
                          Includes your practice information, patient consultations, and schedules
                        </p>
                      </div>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDeleteRoleData('doctor')}
                      >
                        Delete Doctor Data
                      </Button>
                    </div>
                  </div>
                )}

                {user?.roles?.includes('pharmacist') && (
                  <div className="border border-purple-200 bg-purple-50 rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">Pharmacist Data</h4>
                        <p className="text-sm text-gray-600">
                          Includes your pharmacy information and prescription management data
                        </p>
                      </div>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDeleteRoleData('pharmacist')}
                      >
                        Delete Pharmacist Data
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </Card>

            {/* Full Account Deletion */}
            <Card className="p-6 bg-red-50 border-red-200">
              <div className="flex items-start gap-3 mb-4">
                <AlertTriangle className="w-6 h-6 text-red-600 mt-1" />
                <div>
                  <h3 className="text-xl text-red-900 mb-2">Delete Entire Account</h3>
                  <p className="text-red-800 mb-4">
                    This will permanently delete all your data across all roles (healthcare and recruitment). 
                    Your account will be archived for 6 months, after which all data will be permanently deleted.
                  </p>
                </div>
              </div>
              
              <div className="space-y-4">
                <div>
                  <Label htmlFor="delete-confirm" className="text-red-900">
                    Type "DELETE" to confirm full account deletion
                  </Label>
                  <Input
                    id="delete-confirm"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE"
                    className="border-red-300"
                  />
                </div>
                
                <Button 
                  onClick={handleDeleteAccount}
                  variant="destructive"
                  className="bg-red-600 hover:bg-red-700"
                >
                  Delete Entire Account
                </Button>
              </div>
            </Card>
          </TabsContent>

          {/* Notifications Tab */}
          <TabsContent value="notifications">
            <Card className="p-12 text-center bg-white border-gray-200">
              <Bell className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-xl text-gray-900 mb-2">No notifications</h3>
              <p className="text-gray-600">You're all caught up!</p>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      <Footer />
    </div>
  );
}

export default UserDashboard;