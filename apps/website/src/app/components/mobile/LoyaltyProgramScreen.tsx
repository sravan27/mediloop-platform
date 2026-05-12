// Loyalty Program Details & Redemption Screen
import { useState } from 'react';
import { ChevronLeft, Star, Trophy, Gift, CheckCircle2, Zap, Truck, HeadphonesIcon } from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Separator } from '../ui/separator';

interface LoyaltyProgramScreenProps {
  darkMode: boolean;
  onNavigate: (screen: string) => void;
  userRole: 'patient' | 'doctor' | 'pharmacist';
}

export function LoyaltyProgramScreen({ darkMode, onNavigate, userRole }: LoyaltyProgramScreenProps) {
  const [selectedReward, setSelectedReward] = useState<string | null>(null);
  
  // Sample data - will be replaced with real data from API
  const points = {
    available: 2450,
    totalEarned: 3200,
    redeemed: 750
  };

  const rewardOptions = [
    {
      id: '1',
      title: 'Subscription Discount',
      description: 'Get €10 off your next monthly subscription',
      points: 1000,
      icon: Zap,
      color: 'rgb(251, 191, 36)',
      available: true
    },
    {
      id: '2',
      title: 'Free Delivery',
      description: 'One free medication delivery (any order)',
      points: 500,
      icon: Truck,
      color: 'rgb(34, 197, 94)',
      available: true
    },
    {
      id: '3',
      title: 'Priority Support (1 Month)',
      description: '24/7 priority customer support access',
      points: 800,
      icon: HeadphonesIcon,
      color: 'rgb(168, 85, 247)',
      available: true
    },
    {
      id: '4',
      title: 'Subscription Discount (€25)',
      description: 'Get €25 off your next monthly subscription',
      points: 2500,
      icon: Zap,
      color: 'rgb(251, 191, 36)',
      available: false
    },
    {
      id: '5',
      title: 'Free Delivery (3x)',
      description: 'Three free medication deliveries',
      points: 1200,
      icon: Truck,
      color: 'rgb(34, 197, 94)',
      available: true
    },
  ];

  const pointsHistory = [
    { id: '1', date: '2024-12-28', action: 'Referral Bonus - John Smith subscribed', points: 500, type: 'earned' },
    { id: '2', date: '2024-12-20', action: 'Monthly Subscription Payment', points: 100, type: 'earned' },
    { id: '3', date: '2024-12-15', action: 'Redeemed: Free Delivery', points: -500, type: 'redeemed' },
    { id: '4', date: '2024-12-10', action: 'Referral Bonus - Sarah Lee subscribed', points: 500, type: 'earned' },
    { id: '5', date: '2024-12-05', action: 'Completed Health Survey', points: 50, type: 'earned' },
  ];

  const handleRedeem = (rewardId: string, pointsCost: number) => {
    if (points.available >= pointsCost) {
      setSelectedReward(rewardId);
      // In real app, call API to redeem
      setTimeout(() => {
        alert(`✅ Reward redeemed successfully! ${pointsCost} points deducted.`);
        setSelectedReward(null);
      }, 500);
    }
  };

  const getBackScreen = () => {
    if (userRole === 'doctor') return 'doctor-profile-settings';
    if (userRole === 'pharmacist') return 'pharmacist-profile-settings';
    return 'profile';
  };

  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => onNavigate(getBackScreen())}
          className="p-2 rounded-xl transition-all hover:scale-110"
          style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
        >
          <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
        </button>
        <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Loyalty Rewards
        </h2>
      </div>

      {/* Points Summary Card */}
      <div 
        className="p-6 rounded-3xl mb-6"
        style={{
          background: darkMode 
            ? 'linear-gradient(135deg, rgba(20, 184, 166, 0.2), rgba(6, 182, 212, 0.2))' 
            : 'linear-gradient(135deg, rgba(20, 184, 166, 0.1), rgba(6, 182, 212, 0.1))',
          boxShadow: darkMode ? '0 12px 24px rgba(0, 0, 0, 0.4)' : '0 12px 24px rgba(20, 184, 166, 0.2)'
        }}
      >
        <div className="text-center mb-4">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full mb-3"
            style={{
              background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
              boxShadow: '0 8px 16px rgba(20, 184, 166, 0.4)'
            }}
          >
            <Trophy className="w-10 h-10 text-white" />
          </div>
          <h3 className="text-sm mb-2" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
            Available Points
          </h3>
          <p className="text-4xl font-bold mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>
            {points.available.toLocaleString()}
          </p>
          <p className="text-sm" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
            ≈ €{(points.available / 100).toFixed(2)} value
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div 
            className="p-4 rounded-2xl text-center"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
            }}
          >
            <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Total Earned
            </p>
            <p className="text-xl font-bold" style={{ color: 'rgb(34, 197, 94)' }}>
              {points.totalEarned.toLocaleString()}
            </p>
          </div>
          <div 
            className="p-4 rounded-2xl text-center"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white'
            }}
          >
            <p className="text-xs mb-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
              Redeemed
            </p>
            <p className="text-xl font-bold" style={{ color: 'rgb(168, 85, 247)' }}>
              {points.redeemed.toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* Rewards Catalog */}
      <div className="mb-6">
        <h3 className="mb-4 font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Redeem Your Points
        </h3>
        <div className="space-y-3">
          {rewardOptions.map((reward) => {
            const canAfford = points.available >= reward.points;
            const Icon = reward.icon;
            
            return (
              <div
                key={reward.id}
                className="p-5 rounded-3xl transition-all"
                style={{
                  background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                  boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)',
                  opacity: canAfford ? 1 : 0.6
                }}
              >
                <div className="flex items-start gap-4">
                  <div 
                    className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{
                      background: `${reward.color}20`
                    }}
                  >
                    <Icon className="w-7 h-7" style={{ color: reward.color }} />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
                        {reward.title}
                      </h4>
                      {!canAfford && (
                        <Badge className="ml-2" style={{ 
                          background: 'rgba(239, 68, 68, 0.2)', 
                          color: 'rgb(239, 68, 68)', 
                          border: 'none',
                          fontSize: '10px'
                        }}>
                          Locked
                        </Badge>
                      )}
                    </div>
                    
                    <p className="text-sm mb-3" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                      {reward.description}
                    </p>
                    
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <Star className="w-4 h-4" style={{ color: 'rgb(251, 191, 36)' }} />
                        <span className="font-bold" style={{ color: darkMode ? 'white' : 'inherit' }}>
                          {reward.points.toLocaleString()} pts
                        </span>
                      </div>
                      
                      <Button
                        size="sm"
                        className="rounded-xl"
                        disabled={!canAfford || selectedReward === reward.id}
                        style={canAfford ? {
                          background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
                          color: 'white'
                        } : {}}
                        onClick={() => handleRedeem(reward.id, reward.points)}
                      >
                        {selectedReward === reward.id ? 'Processing...' : 'Redeem'}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Points History */}
      <div className="mb-6">
        <h3 className="mb-4 font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Points History
        </h3>
        <div 
          className="rounded-3xl overflow-hidden"
          style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
            boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
          }}
        >
          {pointsHistory.map((item, index) => (
            <div key={item.id}>
              <div className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>
                      {item.action}
                    </p>
                    <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                      {item.date}
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-1 ml-3">
                    <span 
                      className="font-bold"
                      style={{ 
                        color: item.type === 'earned' ? 'rgb(34, 197, 94)' : 'rgb(239, 68, 68)'
                      }}
                    >
                      {item.points > 0 ? '+' : ''}{item.points}
                    </span>
                    <Star 
                      className="w-4 h-4" 
                      style={{ color: 'rgb(251, 191, 36)' }}
                    />
                  </div>
                </div>
              </div>
              {index < pointsHistory.length - 1 && <Separator />}
            </div>
          ))}
        </div>
      </div>

      {/* Info Box */}
      <div 
        className="p-4 rounded-2xl"
        style={{
          background: darkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(59, 130, 246, 0.08)',
          border: '1px solid rgba(59, 130, 246, 0.3)'
        }}
      >
        <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
          💡 <strong>How to earn more points:</strong>
        </p>
        <ul className="text-xs mt-2 space-y-1" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          <li>• Refer friends (500 points per subscription)</li>
          <li>• Monthly subscription renewal (100 points)</li>
          <li>• Complete health surveys (50 points)</li>
          <li>• Leave app reviews (25 points)</li>
        </ul>
      </div>
    </div>
  );
}
