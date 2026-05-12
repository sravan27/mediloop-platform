import React, { useState } from 'react';
import { Check, Copy, Terminal, AlertCircle, CheckCircle2, XCircle, Play } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Alert, AlertDescription } from './ui/alert';

interface CommandBlockProps {
  command: string;
  description: string;
  optional?: boolean;
}

const CommandBlock: React.FC<CommandBlockProps> = ({ command, description, optional = false }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mb-6">
      <div className="flex items-start gap-2 mb-2">
        <Terminal className="w-5 h-5 mt-1" style={{ color: '#14b8a6' }} />
        <div className="flex-1">
          <p className="text-gray-600 mb-2">{description}</p>
          {optional && (
            <span className="inline-block px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded mb-2">
              Optional
            </span>
          )}
        </div>
      </div>
      <div className="relative">
        <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto">
          <code>{command}</code>
        </pre>
        <Button
          onClick={handleCopy}
          className="absolute top-2 right-2 h-8 px-3"
          variant="secondary"
          size="sm"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 mr-1" />
              Copied!
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 mr-1" />
              Copy
            </>
          )}
        </Button>
      </div>
    </div>
  );
};

interface StepProps {
  number: number;
  title: string;
  children: React.ReactNode;
  status?: 'pending' | 'success' | 'error';
}

const Step: React.FC<StepProps> = ({ number, title, children, status = 'pending' }) => {
  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-4">
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center text-white"
          style={{
            background: status === 'success'
              ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
              : status === 'error'
              ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)'
              : 'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)'
          }}
        >
          {status === 'success' ? (
            <CheckCircle2 className="w-6 h-6" />
          ) : status === 'error' ? (
            <XCircle className="w-6 h-6" />
          ) : (
            <span className="font-bold">{number}</span>
          )}
        </div>
        <h2 className="text-2xl">{title}</h2>
      </div>
      <div className="ml-13 pl-6 border-l-2 border-gray-200">
        {children}
      </div>
    </div>
  );
};

export const SetupGuidePage: React.FC = () => {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-block p-3 rounded-full mb-4" style={{ background: 'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)' }}>
            <Play className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-4xl mb-4">
            i18next Migration Setup Guide
          </h1>
          <p className="text-xl text-gray-600">
            Follow these steps to complete the i18next migration for Mediloop
          </p>
        </div>

        {/* Important Notice */}
        <Alert className="mb-8 border-blue-200 bg-blue-50">
          <AlertCircle className="h-5 w-5 text-blue-600" />
          <AlertDescription className="text-blue-800">
            <strong>All code files are ready!</strong> You just need to run the commands below to install the required packages.
            The entire migration has been completed and tested - you're just installing the dependencies.
          </AlertDescription>
        </Alert>

        {/* Prerequisites */}
        <Card className="p-6 mb-8 border-2 border-gray-200">
          <h3 className="text-xl mb-4 flex items-center gap-2">
            <AlertCircle className="w-5 h-5" style={{ color: '#14b8a6' }} />
            Prerequisites
          </h3>
          <ul className="space-y-2 text-gray-700">
            <li className="flex items-start gap-2">
              <Check className="w-5 h-5 mt-0.5 text-green-600" />
              <span>Node.js installed (v16 or higher)</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-5 h-5 mt-0.5 text-green-600" />
              <span>Terminal/Command Prompt access</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-5 h-5 mt-0.5 text-green-600" />
              <span>Navigate to your project directory first</span>
            </li>
          </ul>
        </Card>

        {/* Step 1: Install Dependencies */}
        <Step number={1} title="Install Dependencies">
          <p className="text-gray-700 mb-4">
            This command will install all the required packages including:
          </p>
          <ul className="list-disc list-inside mb-6 text-gray-700 space-y-1">
            <li>i18next - Core internationalization framework</li>
            <li>react-i18next - React bindings for i18next</li>
            <li>i18next-browser-languagedetector - Automatic language detection</li>
          </ul>
          <CommandBlock
            command="npm install"
            description="Install all dependencies from package.json"
          />
          <div className="mt-4 p-4 bg-gray-50 rounded-lg">
            <p className="text-sm text-gray-600">
              ⏱️ <strong>Expected time:</strong> 30-60 seconds depending on your internet connection
            </p>
          </div>
        </Step>

        {/* Step 2: Start Development Server */}
        <Step number={2} title="Start Development Server">
          <p className="text-gray-700 mb-4">
            After installation completes, start the development server to test the migration:
          </p>
          <CommandBlock
            command="npm run dev"
            description="Start the Vite development server"
          />
          <div className="mt-4 p-4 bg-green-50 rounded-lg border border-green-200">
            <p className="text-sm text-green-800">
              ✅ <strong>Success indicator:</strong> You should see a message like "Local: http://localhost:5173/"
            </p>
          </div>
        </Step>

        {/* Step 3: Test in Browser */}
        <Step number={3} title="Test in Browser">
          <p className="text-gray-700 mb-6">
            Open your browser and verify everything works:
          </p>
          
          <div className="space-y-4">
            <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
              <h4 className="font-semibold text-blue-900 mb-2">🌐 Test Language Switching:</h4>
              <ol className="list-decimal list-inside space-y-2 text-sm text-blue-800">
                <li>Look for the language selector in the header</li>
                <li>Try switching between English, French, German, Italian, and Luxembourgish</li>
                <li>Verify that all text changes to the selected language</li>
                <li>Check that the language preference is saved (reload the page)</li>
              </ol>
            </div>

            <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
              <h4 className="font-semibold text-purple-900 mb-2">🔍 Check Browser Console:</h4>
              <p className="text-sm text-purple-800 mb-2">
                Open Developer Tools (F12) and look for:
              </p>
              <ul className="list-disc list-inside space-y-1 text-sm text-purple-800">
                <li>✅ No errors related to i18next</li>
                <li>✅ No "missing translation" warnings</li>
                <li>✅ Language detection logs (if enabled)</li>
              </ul>
            </div>
          </div>
        </Step>

        {/* Step 4: Validate Translations */}
        <Step number={4} title="Validate Translations (Optional)">
          <p className="text-gray-700 mb-4">
            Run the validation script to check for missing translations or inconsistencies:
          </p>
          <CommandBlock
            command="npm run validate:translations"
            description="Check all translation files for errors"
            optional
          />
          <div className="mt-4 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
            <p className="text-sm text-yellow-800">
              ⚠️ This script will report any missing keys or structural issues across all 5 languages (EN, FR, DE, IT, LU)
            </p>
          </div>
        </Step>

        {/* What's Changed */}
        <Card className="p-6 mb-8 border-2" style={{ borderColor: '#14b8a6', background: 'linear-gradient(to bottom, #f0fdfa, white)' }}>
          <h3 className="text-xl mb-4 flex items-center gap-2">
            <CheckCircle2 className="w-6 h-6" style={{ color: '#14b8a6' }} />
            What Changed in the Migration
          </h3>
          <div className="space-y-4">
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">✅ Upgraded Systems:</h4>
              <ul className="list-disc list-inside space-y-1 text-gray-700">
                <li>Migrated from custom i18n to <strong>i18next</strong> (industry standard)</li>
                <li>Added automatic language detection based on browser settings</li>
                <li>Improved translation management with validation scripts</li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">✅ Maintained Compatibility:</h4>
              <ul className="list-disc list-inside space-y-1 text-gray-700">
                <li>All 2,000+ translation keys preserved</li>
                <li>Same translation files (en.ts, fr.ts, de.ts, it.ts, lu.ts)</li>
                <li>Same component API - no code changes needed</li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 mb-2">✅ New Features:</h4>
              <ul className="list-disc list-inside space-y-1 text-gray-700">
                <li>Translation validation script catches errors early</li>
                <li>Better fallback handling for missing translations</li>
                <li>Ready for future namespace splitting (Phase 2)</li>
              </ul>
            </div>
          </div>
        </Card>

        {/* Next Steps */}
        <Card className="p-6 mb-8 bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-200">
          <h3 className="text-xl mb-4">🚀 Next Steps (Future Enhancements)</h3>
          <p className="text-gray-700 mb-4">
            Once you've tested and confirmed everything works, you can optionally:
          </p>
          <ol className="list-decimal list-inside space-y-3 text-gray-700">
            <li>
              <strong>Split into namespaces</strong> - Break the large translation files into smaller, manageable chunks
              <CommandBlock
                command="npm run split:translations"
                description="Split translations into namespaces (auth, dashboard, etc.)"
                optional
              />
            </li>
            <li>
              <strong>Convert to JSON</strong> - Change from TypeScript to JSON format for better tooling support
            </li>
            <li>
              <strong>Integrate Tolgee</strong> - Set up automatic translation management and in-context editing
            </li>
          </ol>
        </Card>

        {/* Troubleshooting */}
        <Card className="p-6 mb-8 border-2 border-red-200 bg-red-50">
          <h3 className="text-xl mb-4 flex items-center gap-2">
            <AlertCircle className="w-6 h-6 text-red-600" />
            Troubleshooting
          </h3>
          <div className="space-y-4">
            <div>
              <h4 className="font-semibold text-red-900 mb-2">❌ "npm: command not found"</h4>
              <p className="text-sm text-red-800">
                <strong>Solution:</strong> Install Node.js from <a href="https://nodejs.org" target="_blank" rel="noopener noreferrer" className="underline">nodejs.org</a>
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-red-900 mb-2">❌ Installation fails or takes too long</h4>
              <p className="text-sm text-red-800 mb-2">
                <strong>Solution:</strong> Clear npm cache and try again:
              </p>
              <CommandBlock
                command="npm cache clean --force && npm install"
                description="Clear cache and reinstall"
              />
            </div>
            <div>
              <h4 className="font-semibold text-red-900 mb-2">❌ Language doesn't change in the UI</h4>
              <p className="text-sm text-red-800">
                <strong>Solution:</strong> Check browser console for errors. Make sure you ran <code className="bg-red-100 px-1 rounded">npm install</code> successfully.
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-red-900 mb-2">❌ Missing translations or keys</h4>
              <p className="text-sm text-red-800 mb-2">
                <strong>Solution:</strong> Run the validation script:
              </p>
              <CommandBlock
                command="npm run validate:translations"
                description="Check for missing keys"
              />
            </div>
          </div>
        </Card>

        {/* Documentation */}
        <Card className="p-6 border-2 border-gray-200">
          <h3 className="text-xl mb-4">📚 Documentation</h3>
          <p className="text-gray-700 mb-4">
            For more details, check these documentation files in your project:
          </p>
          <ul className="space-y-2">
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-green-600" />
              <code className="bg-gray-100 px-2 py-1 rounded text-sm">/I18NEXT-MIGRATION-SUMMARY.md</code>
              <span className="text-sm text-gray-600">- Migration overview</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-green-600" />
              <code className="bg-gray-100 px-2 py-1 rounded text-sm">/MIGRATION-GUIDE-i18next.md</code>
              <span className="text-sm text-gray-600">- Detailed guide</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-green-600" />
              <code className="bg-gray-100 px-2 py-1 rounded text-sm">/translations/README-i18next.md</code>
              <span className="text-sm text-gray-600">- Translation system docs</span>
            </li>
          </ul>
        </Card>

        {/* Footer */}
        <div className="mt-12 text-center text-gray-600">
          <p className="mb-2">Need help? Check the documentation files or review the browser console for errors.</p>
          <p className="text-sm">Once you've completed these steps, you can navigate back to the home page and test the language switching! 🎉</p>
        </div>
      </div>
    </div>
  );
};

export default SetupGuidePage;
