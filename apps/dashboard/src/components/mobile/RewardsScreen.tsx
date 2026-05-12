// Unified Rewards Screen - Combines Loyalty Program and Referral Program
// Accessible from all user profiles (Patient, Doctor, Pharmacist)

import { ChevronLeft, Gift, Users, Star, Copy, Share2, Award, Trophy, Zap } from 'lucide-react';
import { Button } from '../ui/button';
import { Progress } from '../ui/progress';
import { Badge } from '../ui/badge';
import { toast } from 'react-hot-toast';

type ScreenType = string;

interface RewardsScreenProps {
  darkMode: boolean;
  onNavigate: (screen: ScreenType) => void;
  userRole: 'patient' | 'doctor' | 'pharmacist';
  userName: string;
}

export function RewardsScreen({ darkMode, onNavigate, userRole, userName }: RewardsScreenProps) {
  const handleCopyReferralCode = () => {
    const referralCode = 'MEDILOOP2024XYZ';
    navigator.clipboard.writeText(referralCode);
    toast.success('Referral code copied to clipboard!', {
      duration: 3000,
      position: 'bottom-center',
      style: {
        background: darkMode ? '#1f2937' : '#fff',
        color: darkMode ? '#fff' : '#000',
        borderRadius: '12px',
        padding: '16px',
      },
      icon: '✨',
    });
  };

  const handleShare = (platform: string) => {
    toast.success(`Opening ${platform}...`, {
      duration: 2000,
      position: 'bottom-center',
      style: {
        background: darkMode ? '#1f2937' : '#fff',
        color: darkMode ? '#fff' : '#000',
        borderRadius: '12px',
        padding: '16px',
      },
    });
  };

  // Role-specific rewards data
  const loyaltyPoints = userRole === 'patient' ? 2450 : userRole === 'doctor' ? 8950 : 6200;
  const nextTierPoints = userRole === 'patient' ? 3000 : userRole === 'doctor' ? 10000 : 7500;
  const currentTier = userRole === 'patient' ? 'Silver' : userRole === 'doctor' ? 'Platinum' : 'Gold';
  const referralCount = userRole === 'patient' ? 12 : userRole === 'doctor' ? 34 : 18;

  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => onNavigate(userRole === 'doctor' ? 'doctor-profile-settings' : userRole === 'pharmacist' ? 'pharmacist-profile-settings' : 'profile')}
          className="p-2 rounded-xl transition-all hover:scale-110"
          style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
        >
          <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
        </button>
        <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Rewards & Referrals
        </h2>
      </div>

      {/* Loyalty Program Section */}
      <div className="mb-8">
        <h3 className="text-lg mb-4 flex items-center gap-2" style={{ color: darkMode ? 'white' : 'inherit' }}>
          <Gift className="w-5 h-5" style={{ color: 'rgb(168, 85, 247)' }} />
          Loyalty Program
        </h3>

        {/* Current Tier Card */}
        <div 
          className="p-6 rounded-3xl mb-4 overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, rgb(168, 85, 247), rgb(139, 92, 246))',
            boxShadow: '0 20px 40px rgba(168, 85, 247, 0.3)'
          }}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-white/80 text-sm mb-1">Current Tier</p>
              <p className="text-white text-2xl font-bold flex items-center gap-2">
                <Trophy className="w-6 h-6" />
                {currentTier}
              </p>
            </div>
            <div className="text-right">
              <p className="text-white/80 text-sm mb-1">Points</p>
              <p className="text-white text-2xl font-bold">{loyaltyPoints.toLocaleString()}</p>
            </div>
          </div>
          
          <div className="mb-2">
            <div className="flex justify-between text-white/80 text-xs mb-1">
              <span>Progress to next tier</span>
              <span>{nextTierPoints - loyaltyPoints} points to go</span>
            </div>
            <Progress 
              value={(loyaltyPoints / nextTierPoints) * 100} 
              className="h-2"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.2)'
              }}
            />
          </div>
        </div>

        {/* Rewards Catalog */}
        <div className="space-y-3">
          {[
            { name: 'Free Consultation', points: 500, icon: Star, available: true },
            { name: '20% Off Medications', points: 1000, icon: Award, available: true },
            { name: 'Premium Health Report', points: 1500, icon: Zap, available: true },
            { name: 'VIP Support Access', points: 2000, icon: Trophy, available: loyaltyPoints >= 2000 },
          ].map((reward, i) => (
            <div 
              key={i}
              className="p-5 rounded-3xl"
              style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
              }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div 
                    className="w-12 h-12 rounded-xl flex items-center justify-center"
                    style={{
                      background: 'linear-gradient(135deg, rgb(168, 85, 247), rgb(139, 92, 246))',
                      opacity: reward.available ? 1 : 0.5
                    }}
                  >
                    <reward.icon className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <p className="font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>{reward.name}</p>
                    <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                      {reward.points} points
                    </p>
                  </div>
                </div>
                <Button 
                  size="sm"
                  disabled={!reward.available}
                  className="rounded-xl"
                  style={{
                    background: reward.available ? 'linear-gradient(to right, rgb(20, 184, 166), rgb(6, 182, 212))' : undefined,
                    color: 'white'
                  }}
                  onClick={() => onNavigate('loyalty-program')}
                >
                  {reward.available ? 'Redeem' : 'Locked'}
                </Button>
              </div>
            </div>
          ))}
        </div>

        <Button 
          variant="outline"
          className="w-full mt-4 rounded-xl"
          onClick={() => onNavigate('loyalty-program')}
          style={{
            borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : undefined,
            color: darkMode ? 'white' : undefined
          }}
        >
          View All Rewards →
        </Button>
      </div>

      {/* Referral Program Section */}
      <div className="mb-6">
        <h3 className="text-lg mb-4 flex items-center gap-2" style={{ color: darkMode ? 'white' : 'inherit' }}>
          <Users className="w-5 h-5" style={{ color: 'rgb(20, 184, 166)' }} />
          Refer & Earn
        </h3>

        {/* Referral Stats */}
        <div 
          className="p-6 rounded-3xl mb-4"
          style={{
            background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
            boxShadow: '0 20px 40px rgba(20, 184, 166, 0.3)'
          }}
        >
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="text-center">
              <p className="text-white text-3xl font-bold">{referralCount}</p>
              <p className="text-white/80 text-sm">Referrals</p>
            </div>
            <div className="text-center">
              <p className="text-white text-3xl font-bold">{referralCount * 50}</p>
              <p className="text-white/80 text-sm">Points Earned</p>
            </div>
          </div>

          {/* Referral Code */}
          <div 
            className="bg-white/20 backdrop-blur-sm rounded-2xl p-4 mb-4"
          >
            <p className="text-white/80 text-xs mb-2">Your Referral Code</p>
            <div className="flex items-center justify-between">
              <p className="text-white text-xl font-mono font-bold tracking-wider">MEDILOOP2024XYZ</p>
              <button
                onClick={handleCopyReferralCode}
                className="p-2 rounded-lg bg-white/20 hover:bg-white/30 transition-colors"
              >
                <Copy className="w-5 h-5 text-white" />
              </button>
            </div>
          </div>

          <p className="text-white/80 text-sm text-center">
            Earn 50 points for each friend who joins!
          </p>
        </div>

        {/* Share Options */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          {[
            { name: 'WhatsApp', color: 'rgb(37, 211, 102)' },
            { name: 'Email', color: 'rgb(59, 130, 246)' },
            { name: 'SMS', color: 'rgb(251, 146, 60)' },
          ].map((platform) => (
            <button
              key={platform.name}
              onClick={() => handleShare(platform.name)}
              className="p-4 rounded-2xl flex flex-col items-center gap-2 transition-all hover:scale-105"
              style={{
                background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
              }}
            >
              <div 
                className="w-12 h-12 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: `${platform.color}20` }}
              >
                <Share2 className="w-6 h-6" style={{ color: platform.color }} />
              </div>
              <p className="text-xs font-medium" style={{ color: darkMode ? 'white' : 'inherit' }}>
                {platform.name}
              </p>
            </button>
          ))}
        </div>

        <Button 
          variant="outline"
          className="w-full rounded-xl"
          onClick={() => onNavigate('referral-program')}
          style={{
            borderColor: darkMode ? 'rgba(255, 255, 255, 0.1)' : undefined,
            color: darkMode ? 'white' : undefined
          }}
        >
          View Referral Activity →
        </Button>
      </div>
    </div>
  );
}
