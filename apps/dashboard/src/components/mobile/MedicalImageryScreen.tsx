// Medical Imagery Screen Wrapper
import { MedicalImageryViewer } from './MedicalImageryViewer';

interface MedicalImageryScreenProps {
  darkMode: boolean;
  onNavigate: (screen: string) => void;
  userRole?: 'patient' | 'doctor' | 'pharmacist';
}

export function MedicalImageryScreen({ darkMode, onNavigate, userRole = 'patient' }: MedicalImageryScreenProps) {
  return <MedicalImageryViewer darkMode={darkMode} onNavigate={onNavigate} userRole={userRole} />;
}
