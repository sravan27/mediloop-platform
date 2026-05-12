/**
 * Script to split monolithic translation files into namespaces
 * Run with: node scripts/split-translations.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Define namespace mapping
const NAMESPACE_MAP = {
  common: ['common', 'nav', 'header', 'footer', 'countrySelector', 'auth', 'search'],
  home: ['hero', 'features', 'steps', 'cta', 'testimonials', 'stats', 'loyalty', 'partner', 'faq', 'newsletter'],
  services: ['teleconsultations', 'prescriptions', 'delivery', 'prescriptionManagement', 'medicationDelivery', 'chronicCare'],
  pages: ['aboutUsPage', 'howItWorksPage', 'whyMedloopPage', 'whyWeCarePage', 'contact', 'blogPage', 'pressPage', 'helpCenterPage'],
  forPatients: ['forPatientsPage'],
  forProviders: ['forProvidersPage'],
  forPharmacies: ['forPharmacistsPage', 'forOrganizationsPage', 'becomePartnerPage'],
  legal: ['privacyPage', 'termsPage', 'legalNoticePage', 'cookies'],
  safety: ['safetyPage', 'guidelinesPage', 'communityGuidelinesPage'],
  rewards: ['rewardsPage'],
  // Additional namespaces for remaining sections
  _other: ['dashboard', 'careers', 'careersPage', 'hr', 'recruitment']
};

const LANGUAGES = ['en', 'fr', 'it', 'lu', 'de'];

// Helper to extract sections from a translation object
function extractNamespace(translationObj, sections) {
  const result = {};
  for (const section of sections) {
    if (translationObj[section]) {
      result[section] = translationObj[section];
    }
  }
  return result;
}

// Helper to convert object to TypeScript export
function objectToTSExport(obj, indent = 0) {
  const spaces = '  '.repeat(indent);
  
  if (typeof obj === 'string') {
    // Escape single quotes and backslashes
    const escaped = obj.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `'${escaped}'`;
  }
  
  if (typeof obj !== 'object' || obj === null) {
    return String(obj);
  }
  
  const entries = Object.entries(obj);
  if (entries.length === 0) return '{}';
  
  const lines = entries.map(([key, value]) => {
    const valueStr = objectToTSExport(value, indent + 1);
    return `${spaces}  ${key}: ${valueStr},`;
  });
  
  return `{\n${lines.join('\n')}\n${spaces}}`;
}

// Process a single language
async function processLanguage(lang) {
  console.log(`\n🔄 Processing ${lang.toUpperCase()}...`);
  
  // Determine the correct source file
  let sourceFile;
  if (lang === 'de') {
    sourceFile = path.join(__dirname, `../translations/de-full.ts`);
  } else if (lang === 'lu') {
    // Check which lu file to use
    const luComplete = path.join(__dirname, `../translations/lu-complete.ts`);
    const luRegular = path.join(__dirname, `../translations/lu.ts`);
    sourceFile = fs.existsSync(luComplete) ? luComplete : luRegular;
  } else {
    sourceFile = path.join(__dirname, `../translations/${lang}.ts`);
  }
  
  if (!fs.existsSync(sourceFile)) {
    console.log(`   ⚠️  Source file not found: ${sourceFile}`);
    return;
  }
  
  // Dynamically import the translation file
  const translationsModule = await import(sourceFile);
  const translations = translationsModule.default;
  
  // Create language directory
  const langDir = path.join(__dirname, `../translations/${lang}`);
  if (!fs.existsSync(langDir)) {
    fs.mkdirSync(langDir, { recursive: true });
  }
  
  // Split into namespaces
  for (const [namespace, sections] of Object.entries(NAMESPACE_MAP)) {
    if (namespace === '_other') continue; // Skip _other for now
    
    const namespaceData = extractNamespace(translations, sections);
    
    if (Object.keys(namespaceData).length === 0) {
      console.log(`   ⚠️  No data for namespace '${namespace}'`);
      continue;
    }
    
    const tsContent = `// ${namespace.charAt(0).toUpperCase() + namespace.slice(1)} translations for ${lang.toUpperCase()}\nexport default ${objectToTSExport(namespaceData)};\n`;
    
    const outputFile = path.join(langDir, `${namespace}.ts`);
    fs.writeFileSync(outputFile, tsContent);
    console.log(`   ✅ Created ${namespace}.ts (${Object.keys(namespaceData).length} sections)`);
  }
  
  // Create index.ts for the language
  const indexContent = `// Auto-generated index for ${lang.toUpperCase()} translations
import common from './common';
import home from './home';
import services from './services';
import pages from './pages';
import forPatients from './forPatients';
import forProviders from './forProviders';
import forPharmacies from './forPharmacies';
import legal from './legal';
import safety from './safety';
import rewards from './rewards';

export {
  common,
  home,
  services,
  pages,
  forPatients,
  forProviders,
  forPharmacies,
  legal,
  safety,
  rewards,
};

export default {
  common,
  home,
  services,
  pages,
  forPatients,
  forProviders,
  forPharmacies,
  legal,
  safety,
  rewards,
};
`;
  
  fs.writeFileSync(path.join(langDir, 'index.ts'), indexContent);
  console.log(`   ✅ Created index.ts`);
}

// Main execution
async function main() {
  console.log('🚀 Starting translation split process...\n');
  console.log('📋 Namespace mapping:');
  for (const [namespace, sections] of Object.entries(NAMESPACE_MAP)) {
    if (namespace !== '_other') {
      console.log(`   ${namespace}: ${sections.join(', ')}`);
    }
  }
  
  for (const lang of LANGUAGES) {
    await processLanguage(lang);
  }
  
  console.log('\n✨ Translation split complete!\n');
  console.log('📁 New structure:');
  console.log('   /translations/en/*.ts');
  console.log('   /translations/fr/*.ts');
  console.log('   /translations/it/*.ts');
  console.log('   /translations/lu/*.ts');
  console.log('   /translations/de/*.ts');
  console.log('\n🎯 Next steps:');
  console.log('   1. Review the generated files');
  console.log('   2. Update i18n.ts imports');
  console.log('   3. Update LanguageContext to use i18next');
  console.log('   4. Test the application');
}

main().catch(console.error);
