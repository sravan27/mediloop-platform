import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { getSupabaseClient } from '../utils/supabase/client';

// Version marker to confirm new file is loaded
console.log('🆕 AuthContext.tsx v2.0 loaded - client initialized at module level');

export type UserRole = 'patient' | 'doctor' | 'pharmacist' | 'candidate';

export interface UserProfile {
  patient?: {
    medicalHistory?: string[];
    allergies?: string[];
  };
  doctor?: {
    specialization?: string;
    licenseNumber?: string;
  };
  pharmacist?: {
    licenseNumber?: string;
    pharmacy?: string;
  };
  candidate?: {
    applications?: string[];
    resume?: string;
  };
}

export interface User {
  id: string;
  email: string;
  name: string;
  roles: UserRole[];
  activeRole: UserRole;
  profiles: UserProfile;
  accessToken?: string; // Add access token for API calls
}

interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ ok: boolean }>;
  signup: (email: string, password: string, name: string, role?: UserRole) => Promise<void>;
  logout: () => void;
  switchRole: (role: UserRole) => void;
  addRole: (role: UserRole) => Promise<void>;
  canAddRole: (role: UserRole) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Role validation logic
function canCombineRoles(existingRoles: UserRole[], newRole: UserRole): boolean {
  // Doctor and Pharmacist are mutually exclusive
  if (newRole === 'doctor' && existingRoles.includes('pharmacist')) {
    return false;
  }
  if (newRole === 'pharmacist' && existingRoles.includes('doctor')) {
    return false;
  }
  return true;
}

// Get all accessible roles (including implicit patient access for doctor/pharmacist/candidate)
function getAccessibleRoles(userRoles: UserRole[]): UserRole[] {
  const accessible = new Set(userRoles);
  
  // Doctors, Pharmacists, and Candidates implicitly have patient access
  if (userRoles.includes('doctor') || userRoles.includes('pharmacist') || userRoles.includes('candidate')) {
    accessible.add('patient');
  }
  
  return Array.from(accessible);
}

// Get singleton Supabase client at module level (not inside component)
const supabase = getSupabaseClient();

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // Check if user is already logged in on mount
  useEffect(() => {
    const checkSession = async () => {
      const storedUser = localStorage.getItem('mediloop_user');
      if (storedUser) {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
        setIsAuthenticated(true);
        
        // Also check Supabase session
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          // Update user with fresh data from Supabase
          const supabaseUser = session.user;
          const roles = supabaseUser.user_metadata?.roles || ['patient'];
          const updatedUser = {
            id: supabaseUser.id,
            email: supabaseUser.email!,
            name: supabaseUser.user_metadata?.name || supabaseUser.email!.split('@')[0],
            roles: roles,
            activeRole: supabaseUser.user_metadata?.activeRole || roles[0],
            profiles: parsedUser.profiles || {},
            accessToken: session.access_token
          };
          setUser(updatedUser);
          localStorage.setItem('mediloop_user', JSON.stringify(updatedUser));
        }
      }
    };
    
    checkSession();
  }, []);

  const login = async (email: string, password: string) => {
    console.log('🔐 Attempting login for email:', email);
    
    // Real Supabase login
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      console.error('❌ Login error:', error);
      console.error('Error code:', error.status);
      console.error('Error message:', error.message);
      throw error;
    }

    if (data.user) {
      console.log('✅ Login successful! User data:', {
        id: data.user.id,
        email: data.user.email,
        user_metadata: data.user.user_metadata
      });
      
      const supabaseUser = data.user;
      const roles = supabaseUser.user_metadata?.roles || ['patient'];
      
      console.log('👤 User roles from metadata:', roles);
      
      const loggedInUser: User = {
        id: supabaseUser.id,
        email: supabaseUser.email!,
        name: supabaseUser.user_metadata?.name || supabaseUser.email!.split('@')[0],
        roles: roles,
        activeRole: supabaseUser.user_metadata?.activeRole || roles[0],
        profiles: supabaseUser.user_metadata?.profiles || {},
        accessToken: data.session?.access_token
      };
      
      console.log('✅ Created user object with roles:', loggedInUser.roles, 'activeRole:', loggedInUser.activeRole);
      
      setUser(loggedInUser);
      setIsAuthenticated(true);
      localStorage.setItem('mediloop_user', JSON.stringify(loggedInUser));
    }
  };

  const signIn = async (email: string, password: string): Promise<{ ok: boolean }> => {
    try {
      await login(email, password);
      
      // Check if user came from job application
      const fromJobApplication = localStorage.getItem('mediloop_post_login_action');
      
      if (fromJobApplication === 'candidate_portal') {
        // User applied for a job, the role should already be set by backend
        // Just switch to candidate role if they have it
        const storedUser = localStorage.getItem('mediloop_user');
        if (storedUser) {
          const parsedUser = JSON.parse(storedUser);
          
          if (parsedUser.roles.includes('candidate')) {
            // Switch to candidate role
            const updatedUser = {
              ...parsedUser,
              activeRole: 'candidate'
            };
            
            setUser(updatedUser);
            localStorage.setItem('mediloop_user', JSON.stringify(updatedUser));
          }
        }
      }
      
      return { ok: true };
    } catch (error) {
      console.error('Sign in error:', error);
      return { ok: false };
    }
  };

  const signup = async (email: string, password: string, name: string, role: UserRole = 'patient') => {
    // Real Supabase signup
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
          roles: [role],
          activeRole: role,
          profiles: {}
        }
      }
    });

    if (error) {
      console.error('Signup error:', error);
      throw error;
    }

    if (data.user) {
      const supabaseUser = data.user;
      
      const newUser: User = {
        id: supabaseUser.id,
        email,
        name,
        roles: [role],
        activeRole: role,
        profiles: {},
        accessToken: data.session?.access_token
      };
      
      setUser(newUser);
      setIsAuthenticated(true);
      localStorage.setItem('mediloop_user', JSON.stringify(newUser));
    }
  };

  const logout = () => {
    // Sign out from Supabase
    supabase.auth.signOut();
    
    setUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem('mediloop_user');
    // Redirect to home
    window.location.href = '#/';
  };

  const switchRole = (role: UserRole) => {
    if (!user) return;
    
    const accessibleRoles = getAccessibleRoles(user.roles);
    
    if (!accessibleRoles.includes(role)) {
      console.error(`Cannot switch to role ${role} - not accessible`);
      return;
    }

    const updatedUser = {
      ...user,
      activeRole: role
    };

    setUser(updatedUser);
    localStorage.setItem('mediloop_user', JSON.stringify(updatedUser));
    
    // Redirect to appropriate dashboard based on role
    if (role === 'candidate') {
      window.location.href = '#/recruitment/dashboard';
    } else {
      // Healthcare roles (patient, doctor, pharmacist) all use patient dashboard
      window.location.href = '#/patient-dashboard';
    }
  };

  const addRole = async (role: UserRole) => {
    if (!user) return;

    if (!canCombineRoles(user.roles, role)) {
      throw new Error(`Cannot add role ${role} - conflicts with existing roles`);
    }

    if (user.roles.includes(role)) {
      // Role already exists, just switch to it
      switchRole(role);
      return;
    }

    // Add the new role
    const updatedUser = {
      ...user,
      roles: [...user.roles, role],
      activeRole: role
    };

    setUser(updatedUser);
    localStorage.setItem('mediloop_user', JSON.stringify(updatedUser));

    // In production, this would update Supabase
    console.log('Role added:', role);
  };

  const canAddRole = (role: UserRole): boolean => {
    if (!user) return false;
    return canCombineRoles(user.roles, role);
  };

  return (
    <AuthContext.Provider value={{ 
      isAuthenticated, 
      user, 
      login, 
      signIn,
      signup, 
      logout, 
      switchRole,
      addRole,
      canAddRole
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}