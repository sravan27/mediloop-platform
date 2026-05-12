import { useState, useEffect } from 'react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Briefcase, MapPin, DollarSign, Clock, Users, AlertCircle } from 'lucide-react';
import { projectId, publicAnonKey } from '../utils/supabase/info';

interface Job {
  id: string;
  title: string;
  department?: string;
  location?: string;
  type?: string;
  salary?: string;
  description?: string;
  requirements?: string[];
  responsibilities?: string[];
  benefits?: string[];
  status?: string;
  applicants?: number;
  createdAt?: string;
  publishedAt?: string;
}

export default function HRJobsPublic() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abortController = new AbortController();
    
    fetchJobs(abortController.signal);
    
    return () => {
      abortController.abort();
    };
  }, []);

  const fetchJobs = async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      setError(null);
      
      // Verify credentials are available
      console.log('🔐 Credentials check:', {
        projectId: projectId ? '✅ Set' : '❌ Missing',
        publicAnonKey: publicAnonKey ? '✅ Set' : '❌ Missing',
        projectIdValue: projectId,
        keyPreview: publicAnonKey?.substring(0, 20) + '...'
      });
      
      if (!projectId || !publicAnonKey) {
        throw new Error('Supabase credentials not configured. Check /utils/supabase/info.tsx');
      }
      
      const url = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/jobs`;
      console.log('🔍 Fetching jobs from:', url);
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${publicAnonKey}`,
          'Content-Type': 'application/json',
        },
        signal,
      });

      if (signal?.aborted) return;

      console.log('📡 Response received:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        type: response.type,
        url: response.url,
        headers: Object.fromEntries(response.headers.entries())
      });

      // Try to get the response body regardless of status
      let data;
      const responseText = await response.text();
      console.log('📄 Raw response text:', responseText);
      
      try {
        data = JSON.parse(responseText);
        console.log('📦 Parsed response data:', data);
      } catch (parseError) {
        console.error('❌ Failed to parse JSON response:', parseError);
        console.error('Response was:', responseText);
        throw new Error(`Invalid JSON response: ${responseText.substring(0, 100)}`);
      }

      if (!response.ok) {
        console.error('❌ Server error response:', data);
        const errorMessage = data.details || data.error || `HTTP error! status: ${response.status}`;
        throw new Error(errorMessage);
      }

      if (signal?.aborted) return;
      
      // Handle graceful degradation when database isn't set up
      if (data.success === false && Array.isArray(data.jobs)) {
        console.warn('⚠️ Jobs feature degraded:', data.details || data.error);
        console.warn('📋 Full degradation response:', data);
        setJobs([]);
        setError(null); // Don't show error for graceful degradation
        return;
      }
      
      // Extract jobs array from response
      if (data.success && data.jobs) {
        console.log('✅ Jobs loaded successfully:', data.jobs.length, 'jobs');
        setJobs(data.jobs);
      } else {
        console.warn('⚠️ Unexpected response format:', data);
        setJobs([]);
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('ℹ️ Request aborted');
        return;
      }
      console.error('❌ Error fetching jobs:', err);
      console.error('❌ Error name:', err.name);
      console.error('❌ Error type:', err.constructor.name);
      console.error('❌ Error message:', err.message);
      console.error('❌ Error stack:', err.stack);
      console.error('❌ Full error object:', JSON.stringify(err, Object.getOwnPropertyNames(err)));
      if (!signal?.aborted) {
        setError(err.message || 'Failed to fetch jobs');
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-8">
        <div className="max-w-6xl mx-auto">
          <Card className="border-red-200 bg-red-50">
            <CardContent className="pt-6">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-red-600 mt-0.5" />
                <div>
                  <h3 className="text-red-900 mb-1">Error Loading Jobs</h3>
                  <p className="text-red-700 text-sm">{error}</p>
                  <p className="text-red-600 text-sm mt-2">
                    This endpoint requires HR authentication. Please log in as an HR user to access job listings.
                  </p>
                  <Button 
                    onClick={fetchJobs} 
                    variant="outline" 
                    className="mt-4 border-red-300 text-red-700 hover:bg-red-100"
                  >
                    Retry
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 
            className="text-4xl mb-3"
            style={{
              background: 'linear-gradient(135deg, #0d9488 0%, #06b6d4 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            HR Job Listings
          </h1>
          <p className="text-slate-600">
            Backend test view • Total jobs: {jobs.length}
          </p>
        </div>

        {/* Jobs Grid */}
        {jobs.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Briefcase className="h-12 w-12 text-slate-300 mx-auto mb-4" />
              <h3 className="text-slate-900 mb-2">No Jobs Found</h3>
              <p className="text-slate-600 text-sm">
                There are currently no job listings in the system.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {jobs.map((job) => (
              <Card key={job.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <CardTitle className="text-xl">{job.title}</CardTitle>
                    {job.status && (
                      <Badge 
                        variant={job.status === 'published' ? 'default' : 'secondary'}
                        style={{
                          background: job.status === 'published' 
                            ? 'linear-gradient(135deg, #0d9488 0%, #06b6d4 100%)'
                            : undefined
                        }}
                      >
                        {job.status}
                      </Badge>
                    )}
                  </div>
                  
                  <div className="flex flex-wrap gap-3 text-sm text-slate-600">
                    {job.department && (
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="h-4 w-4" />
                        {job.department}
                      </div>
                    )}
                    {job.location && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-4 w-4" />
                        {job.location}
                      </div>
                    )}
                    {job.type && (
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-4 w-4" />
                        {job.type}
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent>
                  {job.salary && (
                    <div className="flex items-center gap-2 text-sm mb-3 text-teal-700">
                      <DollarSign className="h-4 w-4" />
                      {job.salary}
                    </div>
                  )}

                  {job.description && (
                    <p className="text-sm text-slate-600 mb-4 line-clamp-3">
                      {job.description}
                    </p>
                  )}

                  {job.requirements && job.requirements.length > 0 && (
                    <div className="mb-4">
                      <h4 className="text-sm text-slate-700 mb-2">Requirements:</h4>
                      <ul className="text-sm text-slate-600 space-y-1">
                        {job.requirements.slice(0, 3).map((req, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-teal-600 mt-1">•</span>
                            <span className="line-clamp-1">{req}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-4 border-t">
                    <div className="flex items-center gap-1.5 text-sm text-slate-500">
                      <Users className="h-4 w-4" />
                      {job.applicants || 0} applicants
                    </div>
                    
                    <Button 
                      size="sm"
                      style={{
                        background: 'linear-gradient(135deg, #0d9488 0%, #06b6d4 100%)',
                      }}
                    >
                      View Details
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Debug Info */}
        <Card className="mt-8 bg-slate-50 border-slate-200">
          <CardHeader>
            <CardTitle className="text-sm">Debug Information</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs font-mono text-slate-600 space-y-1">
              <div><strong>Endpoint:</strong> https://{projectId}.supabase.co/functions/v1/make-server-0d065801/jobs</div>
              <div><strong>Auth:</strong> Bearer {publicAnonKey.substring(0, 20)}...</div>
              <div><strong>Status:</strong> {error ? 'Error' : 'Success'}</div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}