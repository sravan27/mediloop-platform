/**
 * Translation Validation Script
 * Checks for:
 * - Missing keys across locales
 * - Broken placeholder syntax
 * - Key consistency
 * 
 * Run with: node scripts/validate-translations.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LANGUAGES = ['en', 'fr', 'it', 'lu', 'de'];
const COLORS = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

// Helper to get all keys from a nested object
function getAllKeys(obj, prefix = '') {
  let keys = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      keys = keys.concat(getAllKeys(value, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys;
}

// Helper to check for placeholder issues
function checkPlaceholders(value, key) {
  if (typeof value !== 'string') return [];
  
  const issues = [];
  const placeholderRegex = /\{\{([^}]+)\}\}/g;
  const matches = value.matchAll(placeholderRegex);
  
  for (const match of matches) {
    const placeholder = match[1].trim();
    if (!placeholder) {
      issues.push(`Empty placeholder in key: ${key}`);
    }
  }
  
  // Check for mismatched braces
  const openBraces = (value.match(/\{\{/g) || []).length;
  const closeBraces = (value.match(/\}\}/g) || []).length;
  if (openBraces !== closeBraces) {
    issues.push(`Mismatched braces in key: ${key} (${openBraces} open, ${closeBraces} close)`);
  }
  
  return issues;
}

// Helper to check placeholders in an object
function checkAllPlaceholders(obj, prefix = '') {
  let issues = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      issues = issues.concat(checkAllPlaceholders(value, fullKey));
    } else if (typeof value === 'string') {
      issues = issues.concat(checkPlaceholders(value, fullKey));
    }
  }
  return issues;
}

// Main validation function
async function validateTranslations() {
  console.log(`${COLORS.cyan}🔍 Validating translations...${COLORS.reset}\n`);
  
  let totalErrors = 0;
  let totalWarnings = 0;
  
  // Load all translation files
  const translations = {};
  for (const lang of LANGUAGES) {
    let filePath;
    if (lang === 'de') {
      filePath = path.join(__dirname, `../translations/de-full.ts`);
    } else if (lang === 'lu') {
      const luComplete = path.join(__dirname, `../translations/lu-complete.ts`);
      const luRegular = path.join(__dirname, `../translations/lu.ts`);
      filePath = fs.existsSync(luComplete) ? luComplete : luRegular;
    } else {
      filePath = path.join(__dirname, `../translations/${lang}.ts`);
    }
    
    if (!fs.existsSync(filePath)) {
      console.log(`${COLORS.red}❌ Missing translation file for ${lang.toUpperCase()}: ${filePath}${COLORS.reset}`);
      totalErrors++;
      continue;
    }
    
    try {
      const module = await import(filePath);
      translations[lang] = module.default;
      console.log(`${COLORS.green}✓ Loaded ${lang.toUpperCase()}${COLORS.reset}`);
    } catch (error) {
      console.log(`${COLORS.red}❌ Error loading ${lang.toUpperCase()}: ${error.message}${COLORS.reset}`);
      totalErrors++;
    }
  }
  
  console.log('');
  
  // Get all keys from English (reference)
  const enKeys = getAllKeys(translations['en']);
  console.log(`${COLORS.blue}📊 Total keys in EN (reference): ${enKeys.length}${COLORS.reset}\n`);
  
  // Check each language against English
  for (const lang of LANGUAGES) {
    if (lang === 'en') continue;
    if (!translations[lang]) continue;
    
    console.log(`${COLORS.cyan}Checking ${lang.toUpperCase()}...${COLORS.reset}`);
    
    const langKeys = getAllKeys(translations[lang]);
    const missingKeys = enKeys.filter(key => !langKeys.includes(key));
    const extraKeys = langKeys.filter(key => !enKeys.includes(key));
    
    if (missingKeys.length > 0) {
      console.log(`  ${COLORS.yellow}⚠️  Missing ${missingKeys.length} keys:${COLORS.reset}`);
      missingKeys.slice(0, 10).forEach(key => {
        console.log(`     - ${key}`);
      });
      if (missingKeys.length > 10) {
        console.log(`     ... and ${missingKeys.length - 10} more`);
      }
      totalWarnings += missingKeys.length;
    }
    
    if (extraKeys.length > 0) {
      console.log(`  ${COLORS.yellow}⚠️  Extra ${extraKeys.length} keys (not in EN):${COLORS.reset}`);
      extraKeys.slice(0, 5).forEach(key => {
        console.log(`     - ${key}`);
      });
      if (extraKeys.length > 5) {
        console.log(`     ... and ${extraKeys.length - 5} more`);
      }
      totalWarnings += extraKeys.length;
    }
    
    if (missingKeys.length === 0 && extraKeys.length === 0) {
      console.log(`  ${COLORS.green}✓ All keys match EN${COLORS.reset}`);
    }
    
    console.log('');
  }
  
  // Check for placeholder issues
  console.log(`${COLORS.cyan}Checking placeholder syntax...${COLORS.reset}`);
  for (const [lang, data] of Object.entries(translations)) {
    const issues = checkAllPlaceholders(data);
    if (issues.length > 0) {
      console.log(`  ${COLORS.red}❌ ${lang.toUpperCase()} has ${issues.length} placeholder issues:${COLORS.reset}`);
      issues.slice(0, 5).forEach(issue => {
        console.log(`     - ${issue}`);
      });
      if (issues.length > 5) {
        console.log(`     ... and ${issues.length - 5} more`);
      }
      totalErrors += issues.length;
    } else {
      console.log(`  ${COLORS.green}✓ ${lang.toUpperCase()} placeholders OK${COLORS.reset}`);
    }
  }
  
  console.log('');
  console.log(`${COLORS.cyan}═══════════════════════════════${COLORS.reset}`);
  console.log(`${COLORS.cyan}Summary:${COLORS.reset}`);
  console.log(`  ${COLORS.red}Errors: ${totalErrors}${COLORS.reset}`);
  console.log(`  ${COLORS.yellow}Warnings: ${totalWarnings}${COLORS.reset}`);
  
  if (totalErrors > 0) {
    console.log(`\n${COLORS.red}❌ Validation failed${COLORS.reset}`);
    process.exit(1);
  } else if (totalWarnings > 0) {
    console.log(`\n${COLORS.yellow}⚠️  Validation passed with warnings${COLORS.reset}`);
  } else {
    console.log(`\n${COLORS.green}✅ All validations passed!${COLORS.reset}`);
  }
}

validateTranslations().catch((error) => {
  console.error(`${COLORS.red}Fatal error:${COLORS.reset}`, error);
  process.exit(1);
});
