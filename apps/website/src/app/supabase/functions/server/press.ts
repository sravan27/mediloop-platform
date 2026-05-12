import * as kv from "./kv_store.tsx";
import { createClient } from "npm:@supabase/supabase-js@2";

const PRESS_ARTICLES_KEY = "press_articles";
const PRESS_RELEASES_KEY = "press_releases";
const MEDIA_KIT_KEY = "media_kit";
const COMPANY_FACTS_KEY = "company_facts";
const PRESS_CONTACT_KEY = "press_contact_submissions";

export interface PressArticle {
  id: string;
  publicationName: string;
  publicationLogo?: string;
  title: string;
  externalUrl: string;
  excerpt: string;
  publishDate: string;
  category: "award" | "feature" | "partnership" | "funding" | "other";
  tags: string[];
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PressRelease {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  publishDate: string;
  category: "product" | "partnership" | "funding" | "milestone" | "expansion";
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MediaKitAsset {
  id: string;
  name: string;
  description: string;
  type: "logo" | "screenshot" | "headshot" | "document";
  url: string;
  fileSize?: string;
  createdAt: string;
}

export interface CompanyFacts {
  foundedDate: string;
  numberOfUsers: string;
  numberOfProviders: string;
  numberOfPharmacies: string;
  countriesServed: string[];
  headquarters: string;
  boilerplate: string;
  milestones: Array<{
    year: string;
    title: string;
    description: string;
  }>;
  awards: Array<{
    year: string;
    title: string;
    organization: string;
    description?: string;
  }>;
  updatedAt: string;
}

export interface PressContactSubmission {
  id: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

// Helper function to verify admin access
export async function verifyAdmin(accessToken: string | null): Promise<string | null> {
  if (!accessToken) return null;
  
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );
  
  const { data: { user }, error } = await supabase.auth.getUser(accessToken);
  
  if (error || !user) return null;
  return user.id;
}

// Press Articles functions
export async function getAllPressArticles(): Promise<PressArticle[]> {
  const articles = await kv.get<PressArticle[]>(PRESS_ARTICLES_KEY);
  return articles || [];
}

export async function getPressArticleById(id: string): Promise<PressArticle | null> {
  const articles = await getAllPressArticles();
  return articles.find(article => article.id === id) || null;
}

export async function getFeaturedPressArticles(): Promise<PressArticle[]> {
  const articles = await getAllPressArticles();
  return articles.filter(article => article.featured).sort((a, b) => 
    new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime()
  );
}

export async function getPressArticlesByCategory(category: string): Promise<PressArticle[]> {
  const articles = await getAllPressArticles();
  return articles.filter(article => article.category === category);
}

export async function createPressArticle(article: Omit<PressArticle, "id" | "createdAt" | "updatedAt">): Promise<PressArticle> {
  const articles = await getAllPressArticles();
  const newArticle: PressArticle = {
    ...article,
    id: `press-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  
  articles.push(newArticle);
  await kv.set(PRESS_ARTICLES_KEY, articles);
  return newArticle;
}

export async function updatePressArticle(id: string, updates: Partial<PressArticle>): Promise<PressArticle | null> {
  const articles = await getAllPressArticles();
  const index = articles.findIndex(article => article.id === id);
  
  if (index === -1) return null;
  
  articles[index] = {
    ...articles[index],
    ...updates,
    id: articles[index].id,
    createdAt: articles[index].createdAt,
    updatedAt: new Date().toISOString(),
  };
  
  await kv.set(PRESS_ARTICLES_KEY, articles);
  return articles[index];
}

export async function deletePressArticle(id: string): Promise<boolean> {
  const articles = await getAllPressArticles();
  const filteredArticles = articles.filter(article => article.id !== id);
  
  if (filteredArticles.length === articles.length) return false;
  
  await kv.set(PRESS_ARTICLES_KEY, filteredArticles);
  return true;
}

// Press Releases functions
export async function getAllPressReleases(): Promise<PressRelease[]> {
  const releases = await kv.get<PressRelease[]>(PRESS_RELEASES_KEY);
  return releases || [];
}

export async function getPressReleaseById(id: string): Promise<PressRelease | null> {
  const releases = await getAllPressReleases();
  return releases.find(release => release.id === id) || null;
}

export async function getPressReleaseBySlug(slug: string): Promise<PressRelease | null> {
  const releases = await getAllPressReleases();
  return releases.find(release => release.slug === slug) || null;
}

export async function createPressRelease(release: Omit<PressRelease, "id" | "createdAt" | "updatedAt">): Promise<PressRelease> {
  const releases = await getAllPressReleases();
  const newRelease: PressRelease = {
    ...release,
    id: `release-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  
  releases.push(newRelease);
  await kv.set(PRESS_RELEASES_KEY, releases);
  return newRelease;
}

export async function updatePressRelease(id: string, updates: Partial<PressRelease>): Promise<PressRelease | null> {
  const releases = await getAllPressReleases();
  const index = releases.findIndex(release => release.id === id);
  
  if (index === -1) return null;
  
  releases[index] = {
    ...releases[index],
    ...updates,
    id: releases[index].id,
    createdAt: releases[index].createdAt,
    updatedAt: new Date().toISOString(),
  };
  
  await kv.set(PRESS_RELEASES_KEY, releases);
  return releases[index];
}

export async function deletePressRelease(id: string): Promise<boolean> {
  const releases = await getAllPressReleases();
  const filteredReleases = releases.filter(release => release.id !== id);
  
  if (filteredReleases.length === releases.length) return false;
  
  await kv.set(PRESS_RELEASES_KEY, filteredReleases);
  return true;
}

// Media Kit functions
export async function getMediaKit(): Promise<MediaKitAsset[]> {
  const assets = await kv.get<MediaKitAsset[]>(MEDIA_KIT_KEY);
  return assets || [];
}

export async function addMediaKitAsset(asset: Omit<MediaKitAsset, "id" | "createdAt">): Promise<MediaKitAsset> {
  const assets = await getMediaKit();
  const newAsset: MediaKitAsset = {
    ...asset,
    id: `asset-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    createdAt: new Date().toISOString(),
  };
  
  assets.push(newAsset);
  await kv.set(MEDIA_KIT_KEY, assets);
  return newAsset;
}

export async function deleteMediaKitAsset(id: string): Promise<boolean> {
  const assets = await getMediaKit();
  const filteredAssets = assets.filter(asset => asset.id !== id);
  
  if (filteredAssets.length === assets.length) return false;
  
  await kv.set(MEDIA_KIT_KEY, filteredAssets);
  return true;
}

// Company Facts functions
export async function getCompanyFacts(): Promise<CompanyFacts | null> {
  return await kv.get<CompanyFacts>(COMPANY_FACTS_KEY);
}

export async function updateCompanyFacts(facts: CompanyFacts): Promise<CompanyFacts> {
  const updatedFacts = {
    ...facts,
    updatedAt: new Date().toISOString(),
  };
  
  await kv.set(COMPANY_FACTS_KEY, updatedFacts);
  return updatedFacts;
}

// Press Contact Submissions functions
export async function getAllPressContactSubmissions(): Promise<PressContactSubmission[]> {
  const submissions = await kv.get<PressContactSubmission[]>(PRESS_CONTACT_KEY);
  return submissions || [];
}

export async function getPressContactSubmissionById(id: string): Promise<PressContactSubmission | null> {
  const submissions = await getAllPressContactSubmissions();
  return submissions.find(submission => submission.id === id) || null;
}

export async function createPressContactSubmission(submission: Omit<PressContactSubmission, "id" | "createdAt">): Promise<PressContactSubmission> {
  const submissions = await getAllPressContactSubmissions();
  const newSubmission: PressContactSubmission = {
    ...submission,
    id: `submission-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    createdAt: new Date().toISOString(),
  };
  
  submissions.push(newSubmission);
  await kv.set(PRESS_CONTACT_KEY, submissions);
  return newSubmission;
}

export async function deletePressContactSubmission(id: string): Promise<boolean> {
  const submissions = await getAllPressContactSubmissions();
  const filteredSubmissions = submissions.filter(submission => submission.id !== id);
  
  if (filteredSubmissions.length === submissions.length) return false;
  
  await kv.set(PRESS_CONTACT_KEY, filteredSubmissions);
  return true;
}

// Initialize with default data
export async function initializePress() {
  const articles = await getAllPressArticles();
  const releases = await getAllPressReleases();
  const facts = await getCompanyFacts();
  
  if (articles.length === 0) {
    // Add sample press articles
    await createPressArticle({
      publicationName: "TechCrunch",
      publicationLogo: "https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=200&h=200&fit=crop",
      title: "Mediloop Raises €5M to Revolutionize Healthcare in Luxembourg",
      externalUrl: "https://techcrunch.com/example",
      excerpt: "Mediloop, the innovative e-health platform, announces a major funding round to expand its digital healthcare services across Luxembourg and France.",
      publishDate: "2024-10-15",
      category: "funding",
      tags: ["funding", "healthcare", "digital health"],
      featured: true,
    });
    
    await createPressArticle({
      publicationName: "L'essentiel",
      publicationLogo: "https://images.unsplash.com/photo-1586339949916-3e9457bef6d3?w=200&h=200&fit=crop",
      title: "Mediloop: La Révolution Numérique de la Santé au Luxembourg",
      externalUrl: "https://lessentiel.lu/example",
      excerpt: "L'essentiel explore comment Mediloop transforme le système de santé luxembourgeois avec sa plateforme digitale innovante qui connecte patients, médecins et pharmacies.",
      publishDate: "2024-09-20",
      category: "feature",
      tags: ["healthcare", "innovation", "Luxembourg", "digital"],
      featured: true,
    });
  }
  
  if (releases.length === 0) {
    // Add sample press release
    await createPressRelease({
      title: "Mediloop Launches New Chronic Care Management Platform",
      slug: "chronic-care-management-launch",
      excerpt: "Mediloop announces the launch of its comprehensive chronic care management platform, featuring automated reminders and wearable integration.",
      content: "Full press release content here...",
      publishDate: "2024-11-01",
      category: "product",
      featured: true,
    });
  }
  
  if (!facts) {
    // Initialize default company facts
    await updateCompanyFacts({
      foundedDate: "2023",
      numberOfUsers: "10,000+",
      numberOfProviders: "500+",
      numberOfPharmacies: "150+",
      countriesServed: ["Luxembourg", "France"],
      headquarters: "Luxembourg City, Luxembourg",
      boilerplate: "Mediloop is a comprehensive e-health platform that digitalizes the entire health cycle, from patient consultations to prescription management, pharmacy delivery, and chronic disease care. Integrating with leading wearables and health organizations like CNS and Assurance Maladie, Mediloop makes healthcare accessible, efficient, and patient-centered.",
      milestones: [
        {
          year: "2023",
          title: "Company Founded",
          description: "Mediloop was founded with a vision to transform healthcare in Luxembourg and France",
        },
        {
          year: "2024",
          title: "50,000 Users Milestone",
          description: "Reached 50,000 active users across Luxembourg and France",
        },
      ],
      awards: [
        {
          year: "2024",
          title: "Best Digital Health Innovation",
          organization: "European Healthcare Awards",
          description: "Recognized for innovative approach to integrated healthcare delivery",
        },
      ],
      updatedAt: new Date().toISOString(),
    });
  }
}

// Reset press articles with fresh default data
export async function resetPressArticles(): Promise<void> {
  // Clear existing articles
  await kv.set(PRESS_ARTICLES_KEY, []);
  
  // Add fresh sample articles
  await createPressArticle({
    publicationName: "TechCrunch",
    publicationLogo: "https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=200&h=200&fit=crop",
    title: "Mediloop Raises €5M to Revolutionize Healthcare in Luxembourg",
    externalUrl: "https://techcrunch.com/example",
    excerpt: "Mediloop, the innovative e-health platform, announces a major funding round to expand its digital healthcare services across Luxembourg and France.",
    publishDate: "2024-10-15",
    category: "funding",
    tags: ["funding", "healthcare", "digital health"],
    featured: true,
  });
  
  await createPressArticle({
    publicationName: "L'essentiel",
    publicationLogo: "https://images.unsplash.com/photo-1586339949916-3e9457bef6d3?w=200&h=200&fit=crop",
    title: "Mediloop: La Révolution Numérique de la Santé au Luxembourg",
    externalUrl: "https://lessentiel.lu/example",
    excerpt: "L'essentiel explore comment Mediloop transforme le système de santé luxembourgeois avec sa plateforme digitale innovante qui connecte patients, médecins et pharmacies.",
    publishDate: "2024-09-20",
    category: "feature",
    tags: ["healthcare", "innovation", "Luxembourg", "digital"],
    featured: true,
  });
  
  await createPressArticle({
    publicationName: "Luxembourg Times",
    publicationLogo: "https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=200&h=200&fit=crop",
    title: "How Mediloop is Transforming Healthcare Access in the Grand Duchy",
    externalUrl: "https://luxtimes.lu/example",
    excerpt: "The Luxembourg Times examines how Mediloop's integrated platform is making healthcare more accessible and efficient for residents across Luxembourg, from teleconsultations to medication delivery.",
    publishDate: "2024-08-10",
    category: "feature",
    tags: ["healthcare", "Luxembourg", "technology", "innovation"],
    featured: true,
  });
}