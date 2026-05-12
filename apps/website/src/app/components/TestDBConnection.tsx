import React, { useEffect, useState } from 'react';
import { projectId, publicAnonKey } from '../utils/supabase/client';

interface TestResult {
  status: 'loading' | 'success' | 'error';
  message?: string;
  details?: any;
}

export function TestDBConnection() {
  const [envTest, setEnvTest] = useState<TestResult>({ status: 'loading' });
  const [connectionTest, setConnectionTest] = useState<TestResult>({ status: 'loading' });
  const [tablesTest, setTablesTest] = useState<TestResult>({ status: 'loading' });
  const [allPassed, setAllPassed] = useState<boolean | null>(null);

  useEffect(() => {
    runTests();
  }, []);

  async function runTests() {
    // Test 1: Check if DATABASE_URL environment variable is set
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/test-db-env`,
        {
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`
          }
        }
      );

      const data = await response.json();

      if (data.hasEnvVar) {
        setEnvTest({
          status: 'success',
          message: 'DATABASE_URL is configured',
          details: data
        });
      } else {
        setEnvTest({
          status: 'error',
          message: 'DATABASE_URL is not set',
          details: data
        });
      }
    } catch (error: any) {
      setEnvTest({
        status: 'error',
        message: `Error: ${error.message}`
      });
    }

    // Test 2: Test actual database connection
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/test-db-connection`,
        {
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`
          }
        }
      );

      const data = await response.json();

      if (data.success) {
        setConnectionTest({
          status: 'success',
          message: 'Connection successful!',
          details: data
        });
      } else {
        setConnectionTest({
          status: 'error',
          message: 'Connection failed',
          details: data
        });
      }
    } catch (error: any) {
      setConnectionTest({
        status: 'error',
        message: `Error: ${error.message}`
      });
    }

    // Test 3: Verify required tables exist
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/test-db-tables`,
        {
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`
          }
        }
      );

      const data = await response.json();

      if (data.success) {
        const requiredTables = ['job_applications', 'interview_schedules', 'candidate_messages', 'application_timeline'];
        const foundTables = data.tables || [];
        const missingTables = requiredTables.filter((t: string) => !foundTables.includes(t));

        if (missingTables.length === 0) {
          setTablesTest({
            status: 'success',
            message: 'All required tables exist',
            details: { ...data, missingTables: [] }
          });
        } else {
          setTablesTest({
            status: 'error',
            message: `Missing tables: ${missingTables.join(', ')}`,
            details: { ...data, missingTables }
          });
        }
      } else {
        setTablesTest({
          status: 'error',
          message: 'Could not query tables',
          details: data
        });
      }
    } catch (error: any) {
      setTablesTest({
        status: 'error',
        message: `Error: ${error.message}`
      });
    }

    // Check if all passed
    setTimeout(() => {
      const passed = 
        envTest.status === 'success' && 
        connectionTest.status === 'success' && 
        tablesTest.status === 'success';
      setAllPassed(passed);
    }, 1000);
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'loading':
        return '⏳';
      case 'success':
        return '✅';
      case 'error':
        return '❌';
      default:
        return '⏳';
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)',
      padding: '40px 20px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    }}>
      <div style={{
        maxWidth: '800px',
        margin: '0 auto',
        background: 'white',
        borderRadius: '20px',
        padding: '40px',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
      }}>
        <h1 style={{
          color: '#0f766e',
          marginBottom: '10px',
          fontSize: '28px'
        }}>
          🔧 Database Connection Test
        </h1>
        <p style={{
          color: '#64748b',
          marginBottom: '30px',
          fontSize: '14px'
        }}>
          Testing PostgreSQL connection for Mediloop recruitment system
        </p>

        {/* Summary */}
        {allPassed !== null && (
          <div style={{
            background: allPassed 
              ? 'linear-gradient(135deg, #f0fdfa 0%, #ecfeff 100%)'
              : 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
            border: `2px solid ${allPassed ? '#5eead4' : '#fca5a5'}`,
            borderRadius: '12px',
            padding: '20px',
            marginBottom: '30px',
            textAlign: 'center'
          }}>
            <h2 style={{
              fontSize: '20px',
              marginBottom: '8px',
              color: allPassed ? '#065f46' : '#991b1b'
            }}>
              {allPassed ? '✅ All Tests Passed!' : '❌ Some Tests Failed'}
            </h2>
            <p style={{ color: allPassed ? '#065f46' : '#991b1b', margin: 0 }}>
              {allPassed 
                ? 'Your database connection is working perfectly.'
                : 'Please review the errors below and fix the issues.'}
            </p>
          </div>
        )}

        {/* Test 1: Environment Variable */}
        <div style={{
          background: '#f8fafc',
          border: '2px solid #e2e8f0',
          borderRadius: '12px',
          padding: '20px',
          marginBottom: '15px'
        }}>
          <h3 style={{
            color: '#334155',
            marginBottom: '10px',
            fontSize: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span style={{ fontSize: '24px' }}>{getStatusIcon(envTest.status)}</span>
            Environment Variable Check
          </h3>
          
          {envTest.status === 'loading' && (
            <div style={{ color: '#64748b' }}>Testing...</div>
          )}
          
          {envTest.status === 'success' && (
            <div style={{
              background: 'white',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '15px',
              marginTop: '10px'
            }}>
              <div style={{ color: '#065f46', fontWeight: 600, marginBottom: '8px' }}>
                ✓ {envTest.message}
              </div>
              <div style={{ color: '#334155', fontSize: '13px', fontFamily: 'monospace' }}>
                Connection string format: {envTest.details?.format}
              </div>
            </div>
          )}
          
          {envTest.status === 'error' && (
            <div style={{
              background: '#fef2f2',
              border: '1px solid #fca5a5',
              borderRadius: '8px',
              padding: '15px',
              marginTop: '10px',
              borderLeft: '4px solid #dc2626'
            }}>
              <div style={{ color: '#dc2626', fontWeight: 600, marginBottom: '8px' }}>
                ✗ {envTest.message}
              </div>
              <div style={{ color: '#991b1b', fontSize: '13px' }}>
                Please configure the DATABASE_URL in Supabase Edge Functions secrets.
              </div>
            </div>
          )}
        </div>

        {/* Test 2: Database Connection */}
        <div style={{
          background: '#f8fafc',
          border: '2px solid #e2e8f0',
          borderRadius: '12px',
          padding: '20px',
          marginBottom: '15px'
        }}>
          <h3 style={{
            color: '#334155',
            marginBottom: '10px',
            fontSize: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span style={{ fontSize: '24px' }}>{getStatusIcon(connectionTest.status)}</span>
            Database Connection Test
          </h3>
          
          {connectionTest.status === 'loading' && (
            <div style={{ color: '#64748b' }}>Testing...</div>
          )}
          
          {connectionTest.status === 'success' && (
            <div style={{
              background: 'white',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '15px',
              marginTop: '10px'
            }}>
              <div style={{ color: '#065f46', fontWeight: 600, marginBottom: '8px' }}>
                ✓ {connectionTest.message}
              </div>
              <div style={{ color: '#334155', fontSize: '13px', fontFamily: 'monospace' }}>
                Server version: {connectionTest.details?.version}<br />
                Response time: {connectionTest.details?.responseTime}
              </div>
            </div>
          )}
          
          {connectionTest.status === 'error' && (
            <div style={{
              background: '#fef2f2',
              border: '1px solid #fca5a5',
              borderRadius: '8px',
              padding: '15px',
              marginTop: '10px',
              borderLeft: '4px solid #dc2626'
            }}>
              <div style={{ color: '#dc2626', fontWeight: 600, marginBottom: '8px' }}>
                ✗ {connectionTest.message}
              </div>
              <div style={{ color: '#991b1b', fontSize: '13px', marginBottom: '10px' }}>
                {connectionTest.details?.error || 'Unknown error'}
              </div>
              
              {/* Show debug info */}
              {connectionTest.details?.debugInfo && (
                <div style={{ 
                  background: '#fff7ed', 
                  border: '1px solid #fed7aa',
                  borderRadius: '6px',
                  padding: '12px',
                  marginBottom: '10px',
                  fontSize: '12px',
                  fontFamily: 'monospace'
                }}>
                  <div style={{ color: '#9a3412', fontWeight: 600, marginBottom: '6px' }}>
                    🔍 Debug Information:
                  </div>
                  <div style={{ color: '#9a3412' }}>
                    Connection string: {connectionTest.details.debugInfo.connectionStringFormat}
                  </div>
                  {connectionTest.details.errorCode && (
                    <div style={{ color: '#9a3412', marginTop: '4px' }}>
                      Error code: {connectionTest.details.errorCode}
                    </div>
                  )}
                  {connectionTest.details.debugInfo.hint && (
                    <div style={{ color: '#ea580c', marginTop: '6px', fontWeight: 600 }}>
                      💡 {connectionTest.details.debugInfo.hint}
                    </div>
                  )}
                </div>
              )}
              
              <div style={{ color: '#991b1b', fontSize: '12px' }}>
                <strong>Possible causes:</strong><br />
                1. Incorrect password in DATABASE_URL<br />
                2. Database server is not accessible<br />
                3. Connection pooler is not configured
              </div>
            </div>
          )}
        </div>

        {/* Test 3: Table Verification */}
        <div style={{
          background: '#f8fafc',
          border: '2px solid #e2e8f0',
          borderRadius: '12px',
          padding: '20px',
          marginBottom: '15px'
        }}>
          <h3 style={{
            color: '#334155',
            marginBottom: '10px',
            fontSize: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span style={{ fontSize: '24px' }}>{getStatusIcon(tablesTest.status)}</span>
            Table Verification
          </h3>
          
          {tablesTest.status === 'loading' && (
            <div style={{ color: '#64748b' }}>Testing...</div>
          )}
          
          {tablesTest.status === 'success' && (
            <div style={{
              background: 'white',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '15px',
              marginTop: '10px'
            }}>
              <div style={{ color: '#065f46', fontWeight: 600, marginBottom: '8px' }}>
                ✓ {tablesTest.message}
              </div>
              <div style={{ color: '#334155', fontSize: '13px', fontFamily: 'monospace' }}>
                Tables found: {tablesTest.details?.tables?.join(', ')}<br />
                Total tables: {tablesTest.details?.count}
              </div>
            </div>
          )}
          
          {tablesTest.status === 'error' && (
            <div style={{
              background: '#fef2f2',
              border: '1px solid #fca5a5',
              borderRadius: '8px',
              padding: '15px',
              marginTop: '10px',
              borderLeft: '4px solid #dc2626'
            }}>
              <div style={{ color: '#dc2626', fontWeight: 600, marginBottom: '8px' }}>
                ✗ {tablesTest.message}
              </div>
              <div style={{ color: '#991b1b', fontSize: '13px', marginBottom: '10px' }}>
                {tablesTest.details?.error || 'Table verification failed'}
              </div>
              {tablesTest.details?.tables && (
                <div style={{ color: '#991b1b', fontSize: '12px' }}>
                  Found tables: {tablesTest.details.tables.join(', ') || 'none'}<br />
                  {tablesTest.details.missingTables && tablesTest.details.missingTables.length > 0 && (
                    <>Missing: {tablesTest.details.missingTables.join(', ')}</>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <a
          href="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: 'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)',
            color: 'white',
            padding: '12px 24px',
            borderRadius: '10px',
            textDecoration: 'none',
            fontWeight: '600',
            fontSize: '14px',
            marginTop: '20px',
            boxShadow: '0 4px 12px rgba(20, 184, 166, 0.3)'
          }}
        >
          ← Back to Home
        </a>
        
        <div style={{
          marginTop: '20px',
          padding: '15px',
          background: '#fff7ed',
          border: '2px solid #fed7aa',
          borderRadius: '10px'
        }}>
          <h4 style={{ color: '#9a3412', marginBottom: '10px', fontSize: '14px' }}>
            🔍 Need to see detailed logs?
          </h4>
          <p style={{ color: '#9a3412', fontSize: '13px', marginBottom: '10px' }}>
            Open your browser's Developer Console (F12) and check the Network tab for the test-db-connection request. 
            The server logs will show the exact connection string format and detailed error messages.
          </p>
          <button
            onClick={() => runTests()}
            style={{
              background: '#ea580c',
              color: 'white',
              padding: '10px 20px',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '13px'
            }}
          >
            🔄 Re-run Tests
          </button>
        </div>
      </div>
    </div>
  );
}