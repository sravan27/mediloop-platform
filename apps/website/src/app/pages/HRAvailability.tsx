import { HRHeader } from "../components/HRHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { useEffect, useState } from "react";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Badge } from "../components/ui/badge";
import { Checkbox } from "../components/ui/checkbox";
import { Calendar, Clock, Plus, Trash2, Save } from "lucide-react";
import { useHRAPI } from "../hooks/useHRAPI";
import { toast } from "sonner";

export function HRAvailability() {
  const { user, isAuthenticated } = useAuth();
  const api = useHRAPI();
  const [availabilities, setAvailabilities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddDialog, setShowAddDialog] = useState(false);
  
  // Form state
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [slotDuration, setSlotDuration] = useState(60);

  const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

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

    fetchAvailabilities();
  }, [isAuthenticated]);

  const fetchAvailabilities = async () => {
    try {
      setLoading(true);
      const data = await api.fetchAvailabilities();
      setAvailabilities(data);
    } catch (error) {
      console.error('Error fetching availabilities:', error);
      toast.error('Failed to load availabilities');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAvailability = async () => {
    if (selectedDays.length === 0) {
      toast.error('Please select at least one day');
      return;
    }
    
    if (startTime >= endTime) {
      toast.error('End time must be after start time');
      return;
    }

    try {
      await api.createAvailability({
        recurring: true,
        daysOfWeek: selectedDays,
        startTime,
        endTime,
        slotDuration
      });
      
      toast.success('Availability added successfully');
      setShowAddDialog(false);
      resetForm();
      fetchAvailabilities();
    } catch (error) {
      console.error('Error adding availability:', error);
      toast.error('Failed to add availability');
    }
  };

  const handleDeleteAvailability = async (id: string) => {
    try {
      await api.deleteAvailability(id);
      toast.success('Availability deleted');
      fetchAvailabilities();
    } catch (error) {
      console.error('Error deleting availability:', error);
      toast.error('Failed to delete availability');
    }
  };

  const resetForm = () => {
    setSelectedDays([]);
    setStartTime("09:00");
    setEndTime("17:00");
    setSlotDuration(60);
  };

  const toggleDay = (day: string) => {
    setSelectedDays(prev => 
      prev.includes(day) 
        ? prev.filter(d => d !== day)
        : [...prev, day]
    );
  };

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-teal-50/30 to-blue-50/30">
      <HRHeader />

      <main className="flex-1 max-w-[1400px] mx-auto w-full px-4 lg:px-6 py-12">
        <div className="mb-8">
          <h1 className="text-4xl text-gray-900 mb-2">Interview Availability</h1>
          <p className="text-lg text-gray-600">
            Set your availability for candidate interviews
          </p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card className="p-6 bg-white border-gray-200">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center">
                <Calendar className="w-6 h-6 text-teal-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Active Schedules</p>
                <p className="text-2xl text-gray-900">{availabilities.length}</p>
              </div>
            </div>
          </Card>

          <Card className="p-6 bg-white border-gray-200">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                <Clock className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Avg. Slot Duration</p>
                <p className="text-2xl text-gray-900">
                  {availabilities.length > 0 
                    ? Math.round(availabilities.reduce((sum, a) => sum + a.slotDuration, 0) / availabilities.length)
                    : 0} min
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-6 bg-white border-gray-200">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
                <Calendar className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Days Available</p>
                <p className="text-2xl text-gray-900">
                  {[...new Set(availabilities.flatMap(a => a.daysOfWeek || []))].length}
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Add Availability Button */}
        <div className="mb-6">
          <Button 
            onClick={() => setShowAddDialog(true)}
            className="bg-teal-600 hover:bg-teal-700 text-white"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Availability
          </Button>
        </div>

        {/* Availability List */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
          </div>
        ) : availabilities.length === 0 ? (
          <Card className="p-12 text-center bg-white border-gray-200">
            <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl text-gray-900 mb-2">No Availability Set</h3>
            <p className="text-gray-600 mb-6">
              Add your availability to allow candidates to book interview slots
            </p>
            <Button 
              onClick={() => setShowAddDialog(true)}
              className="bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Your First Availability
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {availabilities.map((availability) => (
              <Card key={availability.id} className="p-6 bg-white border-gray-200 hover:shadow-lg transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="text-lg text-gray-900 mb-1">
                      {availability.recurring ? 'Recurring Schedule' : 'One-time'}
                    </h3>
                    <p className="text-sm text-gray-600">
                      {availability.slotDuration} min slots
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteAvailability(availability.id)}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>

                {/* Days */}
                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-2">Days:</p>
                  <div className="flex flex-wrap gap-2">
                    {availability.daysOfWeek?.map((day: string) => (
                      <Badge key={day} className="bg-teal-100 text-teal-700">
                        {day.substring(0, 3)}
                      </Badge>
                    ))}
                  </div>
                </div>

                {/* Time */}
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <Clock className="w-4 h-4 text-gray-400" />
                  <span>{availability.startTime} - {availability.endTime}</span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Add Availability Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Interview Availability</DialogTitle>
            <DialogDescription>
              Set your recurring weekly availability for candidate interviews
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Days Selection */}
            <div className="space-y-3">
              <Label>Select Days</Label>
              <div className="grid grid-cols-2 gap-3">
                {daysOfWeek.map((day) => (
                  <div
                    key={day}
                    className={`flex items-center space-x-3 p-3 rounded-lg border-2 transition-colors cursor-pointer ${
                      selectedDays.includes(day)
                        ? 'border-teal-500 bg-teal-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                    onClick={() => toggleDay(day)}
                  >
                    <Checkbox
                      checked={selectedDays.includes(day)}
                      onCheckedChange={() => toggleDay(day)}
                    />
                    <span className="text-sm text-gray-900">{day}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Time Range */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start Time</Label>
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>End Time</Label>
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            </div>

            {/* Slot Duration */}
            <div className="space-y-2">
              <Label>Interview Slot Duration (minutes)</Label>
              <div className="flex gap-2">
                {[30, 45, 60, 90].map((duration) => (
                  <Button
                    key={duration}
                    type="button"
                    variant={slotDuration === duration ? "default" : "outline"}
                    onClick={() => setSlotDuration(duration)}
                    className={slotDuration === duration ? "bg-teal-600 hover:bg-teal-700" : ""}
                  >
                    {duration} min
                  </Button>
                ))}
              </div>
            </div>

            {/* Preview */}
            {selectedDays.length > 0 && (
              <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                <p className="text-sm text-blue-900 mb-2">
                  <strong>Preview:</strong>
                </p>
                <p className="text-sm text-blue-800">
                  {selectedDays.join(', ')} from {startTime} to {endTime}, {slotDuration} min slots
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleAddAvailability}
              className="bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Save className="w-4 h-4 mr-2" />
              Save Availability
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}
