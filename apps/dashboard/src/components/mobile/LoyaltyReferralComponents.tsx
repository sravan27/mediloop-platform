// Reusable Loyalty & Referral Program Components for all roles
import { Trophy, Star, Gift, Share2, Copy } from 'lucide-react';
import { toast } from 'sonner';

interface LoyaltyReferralProps {
  darkMode: boolean;
  onNavigate: (screen: string) => void;
  userRole: 'patient' | 'doctor' | 'pharmacist';
  userName: string;
}

export function LoyaltyProgramCard({ darkMode, onNavigate, userRole, userName }: LoyaltyReferralProps) {
  // Sample data - will be replaced with real data from API
  const points = {
    available: 2450,
    totalEarned: 3200,
    redeemed: 750
  };

  const pointValue = (points.available / 100).toFixed(2);

  return (
    <div className="p-6 rounded-3xl mb-3 transition-all hover:scale-[1.02]" style={{
      background: darkMode 
        ? 'linear-gradient(135deg, rgba(20, 184, 166, 0.15), rgba(6, 182, 212, 0.15))' 
        : 'linear-gradient(135deg, rgba(20, 184, 166, 0.08), rgba(6, 182, 212, 0.08))',
      boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(20, 184, 166, 0.15)'
    }}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl" style={{
            background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))'
          }}>
            <Trophy className="w-6 h-6 text-white" />
          </div>
          <div>
            <p className="font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>Loyalty Points</p>
            <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Earn & Redeem</p>
          </div>
        </div>
      </div>
      
      <div className="p-4 rounded-2xl mb-4" style={{
        background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)'
      }}>
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Available Points</p>
          <div className="flex items-center gap-1">
            <Star className="w-4 h-4" style={{ color: 'rgb(251, 191, 36)' }} />
            <span className="font-bold text-lg" style={{ color: darkMode ? 'white' : 'inherit' }}>{points.available.toLocaleString()}</span>
          </div>
        </div>
        <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          ≈ €{pointValue} value
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-3 rounded-xl text-center" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
        }}>
          <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Total Earned</p>
          <p className="font-semibold" style={{ color: 'rgb(34, 197, 94)' }}>{points.totalEarned.toLocaleString()}</p>
        </div>
        <div className="p-3 rounded-xl text-center" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
        }}>
          <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Redeemed</p>
          <p className="font-semibold" style={{ color: 'rgb(168, 85, 247)' }}>{points.redeemed.toLocaleString()}</p>
        </div>
      </div>

      <div className="p-3 rounded-xl mb-4" style={{
        background: darkMode ? 'rgba(251, 191, 36, 0.1)' : 'rgba(251, 191, 36, 0.08)',
        border: '1px solid rgba(251, 191, 36, 0.3)'
      }}>
        <p className="text-xs font-semibold mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>💰 Redeem Points For:</p>
        <ul className="text-xs space-y-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          <li>• Subscription discount (100 pts = €1)</li>
          <li>• Free medication delivery</li>
          <li>• Priority support access</li>
        </ul>
      </div>

      <button 
        className="w-full py-3 px-4 rounded-xl font-semibold transition-all hover:scale-105"
        style={{
          background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
          color: 'white',
          boxShadow: '0 4px 12px rgba(20, 184, 166, 0.4)'
        }}
        onClick={() => onNavigate('loyalty-program')}
      >
        View Rewards & Redeem
      </button>
    </div>
  );
}

export function ReferralProgramCard({ darkMode, onNavigate, userRole, userName }: LoyaltyReferralProps) {
  // Sample data - will be replaced with real data from API
  const referralStats = {
    totalReferred: 12,
    subscribed: 5,
    pending: 7
  };

  // Generate referral code based on role and name
  const getReferralCode = () => {
    const prefix = userRole === 'doctor' ? 'DR' : userRole === 'pharmacist' ? 'PH' : 'PT';
    const nameCode = userName.replace(/[^A-Z]/g, '').toUpperCase().substring(0, 5);
    return `${prefix}-${nameCode}2024`;
  };

  const referralCode = getReferralCode();
  const referralLink = `https://mediloop.lu/join?ref=${referralCode}`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(referralCode);
    toast.success('Referral code copied to clipboard!');
  };

  const handleShareLink = () => {
    if (navigator.share) {
      navigator.share({
        title: 'Join Mediloop',
        text: `Join Mediloop with my referral code ${referralCode} and we both earn rewards!`,
        url: referralLink
      }).catch(() => {
        // Fallback to copying link
        navigator.clipboard.writeText(referralLink);
        toast.success('Referral link copied to clipboard!');
      });
    } else {
      navigator.clipboard.writeText(referralLink);
      toast.success('Referral link copied to clipboard!');
    }
  };

  return (
    <div className="p-6 rounded-3xl transition-all hover:scale-[1.02]" style={{
      background: darkMode 
        ? 'linear-gradient(135deg, rgba(168, 85, 247, 0.15), rgba(236, 72, 153, 0.15))' 
        : 'linear-gradient(135deg, rgba(168, 85, 247, 0.08), rgba(236, 72, 153, 0.08))',
      boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(168, 85, 247, 0.15)'
    }}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl" style={{
            background: 'linear-gradient(135deg, rgb(168, 85, 247), rgb(236, 72, 153))'
          }}>
            <Gift className="w-6 h-6 text-white" />
          </div>
          <div>
            <p className="font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>Refer & Earn</p>
            <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Invite Friends</p>
          </div>
        </div>
      </div>

      <div className="p-4 rounded-2xl mb-4" style={{
        background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)'
      }}>
        <p className="text-xs mb-2" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Your Referral Code</p>
        <div className="flex items-center justify-between p-3 rounded-xl" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
          border: '2px dashed rgb(168, 85, 247)'
        }}>
          <span className="font-mono font-bold text-lg" style={{ 
            color: 'rgb(168, 85, 247)' 
          }}>{referralCode}</span>
          <button 
            className="p-2 rounded-lg transition-all hover:scale-110"
            style={{
              background: 'rgba(168, 85, 247, 0.1)'
            }}
            onClick={handleCopyCode}
          >
            <Copy className="w-4 h-4" style={{ color: 'rgb(168, 85, 247)' }} />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 p-3 rounded-xl mb-4" style={{
        background: darkMode ? 'rgba(34, 197, 94, 0.1)' : 'rgba(34, 197, 94, 0.08)'
      }}>
        <Star className="w-5 h-5 flex-shrink-0" style={{ color: 'rgb(34, 197, 94)' }} />
        <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
          <span className="font-semibold">Earn 500 points</span> when your friend subscribes!
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-3 rounded-xl text-center" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
        }}>
          <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Referred</p>
          <p className="font-bold text-xl" style={{ color: 'rgb(168, 85, 247)' }}>{referralStats.totalReferred}</p>
        </div>
        <div className="p-3 rounded-xl text-center" style={{
          background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
        }}>
          <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>Subscribed</p>
          <p className="font-bold text-xl" style={{ color: 'rgb(34, 197, 94)' }}>{referralStats.subscribed}</p>
        </div>
      </div>

      {referralStats.pending > 0 && (
        <div className="p-3 rounded-xl mb-4 text-center" style={{
          background: darkMode ? 'rgba(251, 146, 60, 0.1)' : 'rgba(251, 146, 60, 0.08)'
        }}>
          <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
            <span className="font-semibold" style={{ color: 'rgb(251, 146, 60)' }}>{referralStats.pending} pending</span> – waiting for subscription
          </p>
        </div>
      )}

      <button 
        className="w-full py-3 px-4 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all hover:scale-105"
        style={{
          background: 'linear-gradient(135deg, rgb(168, 85, 247), rgb(236, 72, 153))',
          color: 'white',
          boxShadow: '0 4px 12px rgba(168, 85, 247, 0.4)'
        }}
        onClick={handleShareLink}
      >
        <Share2 className="w-4 h-4" />
        Share Referral Link
      </button>
    </div>
  );
}

// Combined component for easy use
export function LoyaltyReferralSection({ darkMode, onNavigate, userRole, userName }: LoyaltyReferralProps) {
  return (
    <div className="mb-6">
      <h3 className="mb-3 text-lg" style={{ color: darkMode ? 'white' : 'inherit' }}>Rewards</h3>
      <LoyaltyProgramCard 
        darkMode={darkMode} 
        onNavigate={onNavigate} 
        userRole={userRole}
        userName={userName}
      />
      <ReferralProgramCard 
        darkMode={darkMode} 
        onNavigate={onNavigate} 
        userRole={userRole}
        userName={userName}
      />
    </div>
  );
}