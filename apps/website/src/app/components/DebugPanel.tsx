import { useState } from 'react';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Bug, ChevronDown, ChevronUp, Wrench, Key, HelpCircle, Settings, Database, BookOpen } from 'lucide-react';

export function DebugPanel() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div style={{
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      zIndex: 9999
    }}>
      {isOpen ? (
        <Card className="p-4 w-72 shadow-2xl border-2 border-orange-500 bg-gradient-to-br from-orange-50 to-red-50">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Bug className="w-5 h-5 text-orange-600" />
              <h3 className="font-semibold text-gray-900">Debug Tools</h3>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="text-gray-500 hover:text-gray-700"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2">
            <Button
              onClick={() => window.location.href = '#/setup-guide'}
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2 bg-gradient-to-r from-teal-50 to-cyan-50 border-teal-300 text-teal-700 hover:from-teal-100 hover:to-cyan-100 font-semibold"
            >
              <BookOpen className="w-4 h-4" />
              i18next Setup Guide
            </Button>

            <Button
              onClick={() => window.location.href = '#/forgot-password'}
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2"
            >
              <Key className="w-4 h-4" />
              Reset Password
            </Button>

            <Button
              onClick={() => window.location.href = '#/login-troubleshoot'}
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2"
            >
              <HelpCircle className="w-4 h-4" />
              Login Troubleshoot
            </Button>

            <Button
              onClick={() => window.location.href = '#/debug/auth-test'}
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2"
            >
              <Wrench className="w-4 h-4" />
              Auth Test Tool
            </Button>

            <Button
              onClick={() => window.location.href = '#/debug/auth'}
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2"
            >
              <Settings className="w-4 h-4" />
              Debug Dashboard
            </Button>

            <Button
              onClick={() => window.location.href = '#/debug/database-architecture'}
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2 bg-teal-50 border-teal-300 text-teal-700 hover:bg-teal-100"
            >
              <Database className="w-4 h-4" />
              Database Guide
            </Button>

            <div className="pt-2 border-t border-orange-200">
              <Button
                onClick={() => window.location.href = '#/test-db'}
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2 text-red-600 hover:text-red-700"
              >
                🔧 Test DB Connection
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: 'linear-gradient(135deg, #f97316 0%, #dc2626 100%)',
            color: 'white',
            padding: '12px 20px',
            borderRadius: '12px',
            border: 'none',
            fontWeight: '600',
            fontSize: '14px',
            boxShadow: '0 10px 25px rgba(249, 115, 22, 0.4)',
            cursor: 'pointer',
            transition: 'transform 0.2s, box-shadow 0.2s',
            border: '2px solid rgba(255, 255, 255, 0.2)'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-3px)';
            e.currentTarget.style.boxShadow = '0 15px 35px rgba(249, 115, 22, 0.5)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 10px 25px rgba(249, 115, 22, 0.4)';
          }}
        >
          <Bug className="w-5 h-5" />
          <span>Debug Tools</span>
          <ChevronUp className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}