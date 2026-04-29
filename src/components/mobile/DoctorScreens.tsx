import { Calendar, Users, Pill, FileText, Video, User, Clock, Phone, Search, ChevronLeft, Camera, CheckCircle2, Settings, BarChart3, PenTool, Send, Bell, Menu } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import mediloopLogo from '../assets/mediloop.png';

type ScreenType = string;

interface ScreenHeaderProps {
  title: string;
  onBack: () => void;
  darkMode?: boolean;
}

function ScreenHeader({ title, onBack, darkMode }: ScreenHeaderProps) {
  return (
    <div className="flex items-center gap-4 mb-6">
      <button 
        onClick={onBack}
        className="p-2 rounded-xl transition-all hover:scale-110"
        style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'white',
          boxShadow: darkMode 
            ? '0 4px 12px rgba(0, 0, 0, 0.3)' 
            : '0 4px 12px rgba(0, 0, 0, 0.08)'
        }}
      >
        <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
      </button>
      <h2 className="text-xl" style={{ color: darkMode ? 'white' : 'inherit' }}>{title}</h2>
    </div>
  );
}

// DOCTOR APPOINTMENTS SCREEN
export function DoctorAppointmentsScreen({ darkMode, onNavigate }: { darkMode: boolean; onNavigate: (screen: ScreenType) => void }) {
  const appointments = [
    { id: 1, time: '09:00', patient: 'John Smith', type: 'In-person', reason: 'Annual Checkup', status: 'Confirmed' },
    { id: 2, time: '10:00', patient: 'Emma Wilson', type: 'Video Call', reason: 'Follow-up', status: 'In 15 min' },
    { id: 3, time: '11:30', patient: 'Robert Lee', type: 'In-person', reason: 'Lab Results', status: 'Confirmed' },
    { id: 4, time: '14:00', patient: 'Sarah Johnson', type: 'Video Call', reason: 'Consultation', status: 'Confirmed' },
    { id: 5, time: '15:30', patient: 'Mike Chen', type: 'In-person', reason: 'Prescription Renewal', status: 'Confirmed' },
    { id: 6, time: '16:30', patient: 'Lisa Brown', type: 'Video Call', reason: 'New Patient', status: 'Confirmed' },
  ];

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="My Appointments" onBack={() => onNavigate('doctor-dashboard')} darkMode={darkMode} />
      
      {/* Calendar View Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg" style={{ color: darkMode ? 'white' : 'inherit' }}>Today - Dec 29, 2024</h3>
          <Button variant="outline" className="rounded-xl" onClick={() => onNavigate('doctor-availability')}>
            <Settings className="w-4 h-4 mr-2" />
            Availability
          </Button>
        </div>
      </div>

      {/* Appointments List */}
      <div className="space-y-4">
        {appointments.map((apt) => (
          <div
            key={apt.id}
            className="p-5 rounded-3xl transition-all hover:scale-[1.02] cursor-pointer"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              backdropFilter: darkMode ? 'blur(20px)' : 'none',
              boxShadow: darkMode 
                ? '0 12px 24px rgba(0, 0, 0, 0.3)' 
                : '0 12px 24px rgba(0, 0, 0, 0.08)',
              border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : 'none'
            }}
            onClick={() => onNavigate('doctor-patient-detail')}
          >
            <div className="flex gap-4">
              <div 
                className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0"
                style={{
                  backgroundColor: 'rgba(20, 184, 166, 0.2)',
                  boxShadow: '0 4px 12px rgba(20, 184, 166, 0.3)'
                }}
              >
                {apt.type === 'Video Call' ? (
                  <Video className="w-8 h-8" style={{ color: 'rgb(20, 184, 166)' }} />
                ) : (
                  <User className="w-8 h-8" style={{ color: 'rgb(20, 184, 166)' }} />
                )}
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{apt.patient}</p>
                    <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>{apt.time} • {apt.reason}</p>
                  </div>
                  <Badge className="text-xs border-0" style={{
                    background: apt.status.includes('min') ? 'rgba(239, 68, 68, 0.2)' : 'rgba(20, 184, 166, 0.2)',
                    color: apt.status.includes('min') ? 'rgb(239, 68, 68)' : 'rgb(20, 184, 166)'
                  }}>
                    {apt.status}
                  </Badge>
                </div>
                <div className="flex gap-2 mt-3">
                  {apt.type === 'Video Call' && apt.status.includes('min') && (
                    <button 
                      className="flex-1 rounded-xl text-sm py-2 px-4 transition-all hover:scale-105"
                      style={{
                        background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
                        boxShadow: '0 4px 12px rgba(20, 184, 166, 0.4)',
                        color: 'white',
                        border: 'none',
                        fontWeight: '500'
                      }}
                      onClick={(e) => { e.stopPropagation(); onNavigate('doctor-video-call'); }}
                    >
                      Start Call
                    </button>
                  )}
                  <button 
                    className="flex-1 rounded-xl text-sm py-2 px-4 transition-all hover:scale-105"
                    style={{
                      background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(243, 244, 246)',
                      border: 'none',
                      color: darkMode ? 'white' : 'rgb(75, 85, 99)',
                      fontWeight: '500'
                    }}
                    onClick={(e) => { e.stopPropagation(); onNavigate('doctor-consultation-notes'); }}
                  >
                    <FileText className="w-4 h-4 inline mr-2" />
                    Notes
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// DOCTOR PATIENTS LIST SCREEN
export function DoctorPatientsScreen({ darkMode, onNavigate }: { darkMode: boolean; onNavigate: (screen: ScreenType) => void }) {
  const patients = [
    { id: 1, name: 'John Smith', age: 45, lastVisit: '2024-12-15', condition: 'Diabetes Type 2', risk: 'medium' },
    { id: 2, name: 'Emma Wilson', age: 32, lastVisit: '2024-12-20', condition: 'Hypertension', risk: 'low' },
    { id: 3, name: 'Robert Lee', age: 58, lastVisit: '2024-12-10', condition: 'High Cholesterol', risk: 'high' },
    { id: 4, name: 'Sarah Johnson', age: 28, lastVisit: '2024-12-22', condition: 'Asthma', risk: 'low' },
    { id: 5, name: 'Mike Chen', age: 51, lastVisit: '2024-12-18', condition: 'Arthritis', risk: 'medium' },
  ];

  return (
    <div className="pt-8 pb-28 px-5">
      <ScreenHeader title="My Patients" onBack={() => onNavigate('doctor-dashboard')} darkMode={darkMode} />
      
      {/* Search Bar */}
      <div className="mb-6">
        <div 
          className="flex items-center gap-3 p-4 rounded-2xl"
          style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode 
              ? '0 4px 12px rgba(0, 0, 0, 0.3)' 
              : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
        >
          <Search className="w-5 h-5" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }} />
          <input 
            type="text" 
            placeholder="Search patients..." 
            className="flex-1 bg-transparent outline-none"
            style={{ color: darkMode ? 'white' : 'inherit' }}
          />
        </div>
      </div>

      {/* Patients List */}
      <div className="space-y-4">
        {patients.map((patient) => (
          <div
            key={patient.id}
            className="p-5 rounded-3xl transition-all hover:scale-[1.02] cursor-pointer"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              backdropFilter: darkMode ? 'blur(20px)' : 'none',
              boxShadow: darkMode 
                ? '0 12px 24px rgba(0, 0, 0, 0.3)' 
                : '0 12px 24px rgba(0, 0, 0, 0.08)',
              border: darkMode ? '1px solid rgba(255, 255, 255, 0.1)' : 'none'
            }}
            onClick={() => onNavigate('doctor-patient-detail')}
          >
            <div className="flex gap-4">
              <div 
                className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0 text-xl"
                style={{
                  backgroundColor: 'rgba(20, 184, 166, 0.2)',
                  boxShadow: '0 4px 12px rgba(20, 184, 166, 0.3)',
                  color: 'rgb(20, 184, 166)',
                  fontWeight: 'bold'
                }}
              >
                {patient.name.split(' ').map(n => n[0]).join('')}
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{patient.name}</p>
                    <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                      {patient.age} years • Last visit: {patient.lastVisit}
                    </p>
                  </div>
                  <Badge className="text-xs border-0" style={{
                    background: patient.risk === 'high' ? 'rgba(239, 68, 68, 0.2)' : patient.risk === 'medium' ? 'rgba(251, 191, 36, 0.2)' : 'rgba(34, 197, 94, 0.2)',
                    color: patient.risk === 'high' ? 'rgb(239, 68, 68)' : patient.risk === 'medium' ? 'rgb(251, 191, 36)' : 'rgb(34, 197, 94)'
                  }}>
                    {patient.risk.toUpperCase()}
                  </Badge>
                </div>
                <p className="text-sm mb-3" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                  {patient.condition}
                </p>
                <div className="flex gap-2">
                  <button 
                    className="flex-1 rounded-xl text-sm py-2 px-4 transition-all hover:scale-105"
                    style={{
                      background: 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))',
                      boxShadow: '0 4px 12px rgba(20, 184, 166, 0.4)',
                      color: 'white',
                      border: 'none',
                      fontWeight: '500'
                    }}
                    onClick={(e) => { e.stopPropagation(); onNavigate('doctor-patient-detail'); }}
                  >
                    View Details
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Add more doctor screens... (Will continue in next message due to length)
