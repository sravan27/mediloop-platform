import { useState } from 'react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { CheckCircle2, AlertCircle, Loader2, Database } from 'lucide-react';
import { seedJobsToDatabase, SEED_JOBS } from '../utils/seedJobs';

export function SeedJobsPage() {
  const [isSeeding, setIsSeeding] = useState(false);
  const [results, setResults] = useState<any>(null);

  const handleSeed = async () => {
    setIsSeeding(true);
    setResults(null);
    
    try {
      const result = await seedJobsToDatabase();
      setResults(result);
    } catch (error) {
      setResults({
        success: false,
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      });
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50 to-white py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <div className="w-16 h-16 bg-teal-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <Database className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-4xl text-gray-900 mb-4">Seed Jobs Database</h1>
          <p className="text-xl text-gray-600">
            Import all {SEED_JOBS.length} hardcoded jobs into the Supabase database
          </p>
        </div>

        <Card className="rounded-3xl border-gray-200 p-8 mb-6">
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl text-gray-900 mb-3">What This Does</h2>
              <p className="text-gray-600 mb-4">
                This utility will seed all {SEED_JOBS.length} jobs from the hardcoded data into your Supabase database. 
                After seeding, the Career page and Job Details page will fetch jobs from the database instead of using hardcoded arrays.
              </p>
              <Alert className="border-blue-200 bg-blue-50">
                <AlertCircle className="h-4 w-4 text-blue-600" />
                <AlertTitle className="text-blue-900">Important</AlertTitle>
                <AlertDescription className="text-blue-800">
                  Only run this once! Running it multiple times will create duplicate jobs in the database.
                  If you need to reset, delete all jobs from the database first.
                </AlertDescription>
              </Alert>
            </div>

            <div className="border-t border-gray-200 pt-6">
              <h3 className="text-lg text-gray-900 mb-3">Jobs to be seeded:</h3>
              <div className="bg-gray-50 rounded-xl p-4 max-h-64 overflow-y-auto">
                <ul className="space-y-2">
                  {SEED_JOBS.map((job, index) => (
                    <li key={index} className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
                      <span className="text-gray-700">
                        <strong>{job.title}</strong> - {job.department} ({job.location})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex justify-center pt-4">
              <Button
                onClick={handleSeed}
                disabled={isSeeding}
                className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 text-lg"
                size="lg"
              >
                {isSeeding ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Seeding {SEED_JOBS.length} jobs...
                  </>
                ) : (
                  <>
                    <Database className="w-5 h-5 mr-2" />
                    Seed Database
                  </>
                )}
              </Button>
            </div>
          </div>
        </Card>

        {results && (
          <Card className={`rounded-3xl p-8 ${
            results.success 
              ? 'border-green-200 bg-green-50' 
              : 'border-red-200 bg-red-50'
          }`}>
            <div className="flex items-start gap-4">
              {results.success ? (
                <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-8 h-8 text-red-600 flex-shrink-0" />
              )}
              <div className="flex-1">
                <h3 className={`text-xl mb-2 ${
                  results.success ? 'text-green-900' : 'text-red-900'
                }`}>
                  {results.success ? 'Success!' : 'Error'}
                </h3>
                <p className={`mb-4 ${
                  results.success ? 'text-green-800' : 'text-red-800'
                }`}>
                  {results.message}
                </p>

                {results.results && results.results.length > 0 && (
                  <div className="mt-4">
                    <h4 className="text-sm font-semibold mb-2 text-gray-900">Details:</h4>
                    <div className="bg-white rounded-lg p-4 max-h-96 overflow-y-auto">
                      <ul className="space-y-2">
                        {results.results.map((result: any, index: number) => (
                          <li key={index} className="flex items-start gap-2 text-sm">
                            {result.success ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                                <span className="text-gray-700">
                                  Created: <strong>{result.job?.title || 'Job'}</strong>
                                </span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                                <span className="text-gray-700">
                                  Failed: <strong>{result.title}</strong> - {result.error}
                                </span>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {results.success && (
                  <div className="mt-6 p-4 bg-white rounded-lg border border-green-200">
                    <p className="text-sm text-gray-700">
                      <strong>Next steps:</strong>
                    </p>
                    <ul className="mt-2 space-y-1 text-sm text-gray-600 list-disc list-inside">
                      <li>The Career page will now fetch jobs from the database</li>
                      <li>Job Details page will load job information from the database</li>
                      <li>HR can create new jobs through the HR portal</li>
                      <li>You can visit <a href="/#/careers" className="text-teal-600 hover:underline">/careers</a> to see the seeded jobs</li>
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
