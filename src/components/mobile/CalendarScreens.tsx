// Enhanced Doctor Availability Screen with Multiple Time Slots & Calendar View
// Enhanced Patient Booking Calendar Screen

import { useState } from 'react';
import { ChevronLeft, Plus, X, CheckCircle2, Calendar as CalendarIcon, Video, Clock } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Label } from '../ui/label';

type ScreenType = string;

interface ScreenProps {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
}

// Reusable Screen Header Component
function ScreenHeader({ title, onBack, darkMode }: { title: string; onBack: () => void; darkMode: boolean }) {
  return (
    <div className="flex items-center gap-4 mb-6">
      <button 
        onClick={onBack}
        className="p-2 rounded-xl transition-all hover:scale-110"
        style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'white',
          boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
        }}
      >
        <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
      </button>
      <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>{title}</h2>
    </div>
  );
}

// ================================================================
// ENHANCED DOCTOR AVAILABILITY WITH MULTIPLE SLOTS & CALENDAR
// ================================================================

export function DoctorAvailabilityEnhancedScreen({ darkMode, onNavigate }: ScreenProps) {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'calendar' | 'slots'>('slots');
  
  // Mock availability data - will be from API
  const [availability, setAvailability] = useState<{[key: string]: Array<{start: string; end: string}>}>({
    'Monday': [
      { start: '09:00', end: '12:00' },
      { start: '14:00', end: '18:00' }
    ],
    'Tuesday': [
      { start: '09:00', end: '12:00' }
    ],
    'Wednesday': [
      { start: '09:00', end: '12:00' },
      { start: '14:00', end: '18:00' },
      { start: '19:30', end: '22:00' }
    ],
    'Thursday': [{ start: '09:00', end: '17:00' }],
    'Friday': [{ start: '09:00', end: '13:00' }]
  });

  // Mock appointments - will be from API (WITH PATIENT NAMES for doctor)
  const appointments = [
    { date: '2024-12-30', time: '09:00', patient: 'John Smith', type: 'In-person' },
    { date: '2024-12-30', time: '10:00', patient: 'Emma Wilson', type: 'Video' },
    { date: '2024-12-31', time: '14:00', patient: 'Robert Lee', type: 'In-person' },
    { date: '2025-01-02', time: '09:30', patient: 'Lisa Brown', type: 'Video' },
    { date: '2025-01-02', time: '15:00', patient: 'Michael Chen', type: 'In-person' }
  ];

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const addTimeSlot = (day: string) => {
    setAvailability({
      ...availability,
      [day]: [...(availability[day] || []), { start: '09:00', end: '17:00' }]
    });
  };

  const removeTimeSlot = (day: string, index: number) => {
    setAvailability({
      ...availability,
      [day]: availability[day].filter((_, i) => i !== index)
    });
  };

  const updateTimeSlot = (day: string, index: number, field: 'start' | 'end', value: string) => {
    const newSlots = [...(availability[day] || [])];
    newSlots[index][field] = value;
    setAvailability({
      ...availability,
      [day]: newSlots
    });
  };

  // Generate calendar days for current month
  const getDaysInMonth = () => {
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days = [];
    
    // Add empty slots for days before month starts
    const startingDayOfWeek = firstDay.getDay();
    for (let i = 0; i < (startingDayOfWeek === 0 ? 6 : startingDayOfWeek - 1); i++) {
      days.push(null);
    }
    
    // Add all days in month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }
    
    return days;
  };

  const getAppointmentsForDate = (date: Date) => {
    const dateStr = date.toISOString().split('T')[0];
    return appointments.filter(apt => apt.date === dateStr);
  };

  const hasAvailability = (date: Date) => {
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    return availability[dayName] && availability[dayName].length > 0;
  };

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Manage Availability" onBack={() => onNavigate('doctor-profile-settings')} darkMode={darkMode} />
      
      {/* View Toggle */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setViewMode('slots')}
          className="flex-1 py-2 px-4 rounded-xl text-sm transition-all"
          style={{
            background: viewMode === 'slots' 
              ? 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))'
              : darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(243, 244, 246)',
            color: viewMode === 'slots' ? 'white' : darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)',
            border: 'none',
            fontWeight: viewMode === 'slots' ? '600' : '400'
          }}
        >
          Manage Time Slots
        </button>
        <button
          onClick={() => setViewMode('calendar')}
          className="flex-1 py-2 px-4 rounded-xl text-sm transition-all"
          style={{
            background: viewMode === 'calendar' 
              ? 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))'
              : darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(243, 244, 246)',
            color: viewMode === 'calendar' ? 'white' : darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)',
            border: 'none',
            fontWeight: viewMode === 'calendar' ? '600' : '400'
          }}
        >
          View Calendar
        </button>
      </div>

      {viewMode === 'slots' ? (
        /* Time Slots Management */
        <div className="space-y-4">
          {days.map((day) => (
            <div key={day} className="p-5 rounded-3xl" style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
            }}>
              <div className="flex items-center justify-between mb-3">
                <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{day}</p>
                <button
                  onClick={() => addTimeSlot(day)}
                  className="px-3 py-1 rounded-lg text-xs"
                  style={{
                    background: 'rgba(20, 184, 166, 0.2)',
                    color: 'rgb(20, 184, 166)',
                    border: 'none',
                    fontWeight: '600'
                  }}
                >
                  <Plus className="w-3 h-3 inline mr-1" />Add Slot
                </button>
              </div>

              {(!availability[day] || availability[day].length === 0) ? (
                <p className="text-sm text-center py-2" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  No time slots - Click "Add Slot" to set availability
                </p>
              ) : (
                <div className="space-y-3">
                  {availability[day].map((slot, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <div className="flex-1 grid grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs mb-1 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Start</Label>
                          <input 
                            type="time" 
                            value={slot.start}
                            onChange={(e) => updateTimeSlot(day, index, 'start', e.target.value)}
                            className="w-full p-2 rounded-xl border text-sm"
                            style={{
                              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                              color: darkMode ? 'white' : 'inherit',
                              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
                            }}
                          />
                        </div>
                        <div>
                          <Label className="text-xs mb-1 block" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>End</Label>
                          <input 
                            type="time" 
                            value={slot.end}
                            onChange={(e) => updateTimeSlot(day, index, 'end', e.target.value)}
                            className="w-full p-2 rounded-xl border text-sm"
                            style={{
                              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                              color: darkMode ? 'white' : 'inherit',
                              borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(229, 231, 235)'
                            }}
                          />
                        </div>
                      </div>
                      <button
                        onClick={() => removeTimeSlot(day, index)}
                        className="mt-5 p-2 rounded-lg"
                        style={{
                          background: 'rgba(239, 68, 68, 0.1)',
                          border: 'none'
                        }}
                      >
                        <X className="w-4 h-4" style={{ color: 'rgb(239, 68, 68)' }} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          
          <Button className="w-full rounded-xl py-4 mt-6" style={{
            background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
            color: 'white',
            boxShadow: '0 8px 24px rgba(20, 184, 166, 0.4)'
          }}>
            <CheckCircle2 className="w-5 h-5 mr-2" />Save All Changes
          </Button>
        </div>
      ) : (
        /* Calendar View */
        <div>
          {/* Month Navigation */}
          <div className="flex items-center justify-between mb-6 p-4 rounded-2xl" style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}>
            <button
              onClick={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1))}
              className="p-2 rounded-lg"
              style={{ background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(243, 244, 246)' }}
            >
              <ChevronLeft className="w-5 h-5" style={{ color: darkMode ? 'white' : 'inherit' }} />
            </button>
            <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
              {selectedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </p>
            <button
              onClick={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1))}
              className="p-2 rounded-lg"
              style={{ background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(243, 244, 246)' }}
            >
              <ChevronLeft className="w-5 h-5 rotate-180" style={{ color: darkMode ? 'white' : 'inherit' }} />
            </button>
          </div>

          {/* Legend */}
          <div className="flex gap-4 mb-4 text-xs">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded" style={{ background: 'rgba(34, 197, 94, 0.3)' }}></div>
              <span style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Available</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded" style={{ background: 'rgba(239, 68, 68, 0.3)' }}></div>
              <span style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Booked</span>
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="mb-4">
            {/* Day Headers */}
            <div className="grid grid-cols-7 gap-2 mb-2">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => (
                <div key={day} className="text-center text-xs font-medium py-2" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Days */}
            <div className="grid grid-cols-7 gap-2">
              {getDaysInMonth().map((date, index) => {
                if (!date) {
                  return <div key={index} />;
                }

                const dayAppointments = getAppointmentsForDate(date);
                const isAvailable = hasAvailability(date);
                const hasAppointments = dayAppointments.length > 0;
                const isToday = date.toDateString() === new Date().toDateString();

                return (
                  <div
                    key={index}
                    className="aspect-square rounded-xl p-2 text-center cursor-pointer transition-all hover:scale-105"
                    style={{
                      background: hasAppointments 
                        ? 'rgba(239, 68, 68, 0.2)' 
                        : isAvailable 
                          ? 'rgba(34, 197, 94, 0.2)' 
                          : darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                      border: isToday ? '2px solid rgb(20, 184, 166)' : 'none'
                    }}
                  >
                    <p className="text-sm font-medium mb-1" style={{ 
                      color: hasAppointments 
                        ? 'rgb(239, 68, 68)' 
                        : isAvailable 
                          ? 'rgb(34, 197, 94)' 
                          : darkMode ? 'white' : 'inherit' 
                    }}>
                      {date.getDate()}
                    </p>
                    {dayAppointments.length > 0 && (
                      <div className="text-xs font-medium" style={{ color: 'rgb(239, 68, 68)' }}>
                        {dayAppointments.length}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Appointments for Selected Month - WITH PATIENT NAMES */}
          <div className="mt-6">
            <h3 className="text-lg mb-3" style={{ color: darkMode ? 'white' : 'inherit' }}>Upcoming Appointments</h3>
            <div className="space-y-3">
              {appointments.filter(apt => {
                const aptDate = new Date(apt.date);
                return aptDate.getMonth() === selectedDate.getMonth() && 
                       aptDate.getFullYear() === selectedDate.getFullYear();
              }).map((apt, i) => (
                <div key={i} className="p-4 rounded-3xl" style={{
                  background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                  boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)',
                  borderLeft: '4px solid rgb(239, 68, 68)'
                }}>
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>{apt.patient}</p>
                      <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                        {new Date(apt.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} • {apt.time}
                      </p>
                    </div>
                    <Badge style={{ 
                      background: apt.type === 'Video' ? 'rgba(59, 130, 246, 0.2)' : 'rgba(168, 85, 247, 0.2)',
                      color: apt.type === 'Video' ? 'rgb(59, 130, 246)' : 'rgb(168, 85, 247)',
                      border: 'none'
                    }}>
                      {apt.type}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ================================================================
// PATIENT BOOKING CALENDAR (NO PATIENT NAMES - ONLY AVAILABILITY)
// ================================================================

export function PatientBookingCalendarScreen({ darkMode, onNavigate }: ScreenProps) {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedDoctor] = useState('Dr. Emily Watson'); // Would come from props/context
  
  // Mock availability data - same structure but from API
  const availability = {
    'Monday': [
      { start: '09:00', end: '12:00' },
      { start: '14:00', end: '18:00' }
    ],
    'Tuesday': [
      { start: '09:00', end: '12:00' }
    ],
    'Wednesday': [
      { start: '09:00', end: '12:00' },
      { start: '14:00', end: '18:00' },
      { start: '19:30', end: '22:00' }
    ],
    'Thursday': [{ start: '09:00', end: '17:00' }],
    'Friday': [{ start: '09:00', end: '13:00' }]
  };

  // Mock booked slots (NO PATIENT NAMES - just dates/times)
  const bookedSlots = [
    { date: '2024-12-30', time: '09:00' },
    { date: '2024-12-30', time: '10:00' },
    { date: '2024-12-31', time: '14:00' },
    { date: '2025-01-02', time: '09:30' },
    { date: '2025-01-02', time: '15:00' }
  ];

  // Generate calendar days for current month
  const getDaysInMonth = () => {
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days = [];
    
    const startingDayOfWeek = firstDay.getDay();
    for (let i = 0; i < (startingDayOfWeek === 0 ? 6 : startingDayOfWeek - 1); i++) {
      days.push(null);
    }
    
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }
    
    return days;
  };

  const getBookedSlotsForDate = (date: Date) => {
    const dateStr = date.toISOString().split('T')[0];
    return bookedSlots.filter(slot => slot.date === dateStr);
  };

  const hasAvailability = (date: Date) => {
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    return availability[dayName as keyof typeof availability] && availability[dayName as keyof typeof availability].length > 0;
  };

  const hasBookedSlots = (date: Date) => {
    return getBookedSlotsForDate(date).length > 0;
  };

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="Book Appointment" onBack={() => onNavigate('booking')} darkMode={darkMode} />
      
      {/* Doctor Info */}
      <div className="mb-6 p-4 rounded-2xl" style={{
        background: 'rgba(20, 184, 166, 0.1)',
        border: `1px solid ${darkMode ? 'rgba(20, 184, 166, 0.2)' : 'rgba(20, 184, 166, 0.3)'}`
      }}>
        <p className="text-sm font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{selectedDoctor}</p>
        <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>General Practitioner</p>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-between mb-6 p-4 rounded-2xl" style={{
        background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
        boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
      }}>
        <button
          onClick={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1))}
          className="p-2 rounded-lg"
          style={{ background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(243, 244, 246)' }}
        >
          <ChevronLeft className="w-5 h-5" style={{ color: darkMode ? 'white' : 'inherit' }} />
        </button>
        <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
          {selectedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </p>
        <button
          onClick={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1))}
          className="p-2 rounded-lg"
          style={{ background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(243, 244, 246)' }}
        >
          <ChevronLeft className="w-5 h-5 rotate-180" style={{ color: darkMode ? 'white' : 'inherit' }} />
        </button>
      </div>

      {/* Legend */}
      <div className="flex gap-4 mb-4 text-xs">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded" style={{ background: 'rgba(34, 197, 94, 0.3)' }}></div>
          <span style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Available</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded" style={{ background: 'rgba(239, 68, 68, 0.3)' }}></div>
          <span style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Booked</span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="mb-6">
        {/* Day Headers */}
        <div className="grid grid-cols-7 gap-2 mb-2">
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => (
            <div key={day} className="text-center text-xs font-medium py-2" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Days */}
        <div className="grid grid-cols-7 gap-2">
          {getDaysInMonth().map((date, index) => {
            if (!date) {
              return <div key={index} />;
            }

            const booked = hasBookedSlots(date);
            const available = hasAvailability(date);
            const isToday = date.toDateString() === new Date().toDateString();
            const isPast = date < new Date(new Date().setHours(0, 0, 0, 0));

            return (
              <button
                key={index}
                disabled={isPast || !available}
                className="aspect-square rounded-xl p-2 text-center transition-all hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  background: isPast 
                    ? darkMode ? 'rgba(255, 255, 255, 0.02)' : 'rgb(243, 244, 246)'
                    : booked && available
                      ? 'rgba(239, 68, 68, 0.2)' 
                      : available 
                        ? 'rgba(34, 197, 94, 0.2)' 
                        : darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                  border: isToday ? '2px solid rgb(20, 184, 166)' : 'none'
                }}
              >
                <p className="text-sm font-medium" style={{ 
                  color: isPast
                    ? darkMode ? 'rgb(75, 85, 99)' : 'rgb(156, 163, 175)'
                    : booked && available
                      ? 'rgb(239, 68, 68)' 
                      : available 
                        ? 'rgb(34, 197, 94)' 
                        : darkMode ? 'rgb(148, 163, 184)' : 'inherit' 
                }}>
                  {date.getDate()}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Info Box */}
      <div className="p-4 rounded-2xl" style={{
        background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
        boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
      }}>
        <p className="text-sm mb-2" style={{ color: darkMode ? 'white' : 'inherit' }}>
          <Clock className="w-4 h-4 inline mr-2" style={{ color: 'rgb(20, 184, 166)' }} />
          Select a date to see available time slots
        </p>
        <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          Green dates have available appointments. Red dates are partially or fully booked.
        </p>
      </div>
    </div>
  );
}
