import { projectId, publicAnonKey } from './supabase/info';

export interface HelpArticle {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  readTime: string;
  lastUpdated: string;
  tags: string[];
  helpful?: number;
  views?: number;
  imageUrl: string;
}

const API_URL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801`;

async function fetchFromAPI(endpoint: string, signal?: AbortSignal) {
  console.log(`Fetching from: ${API_URL}${endpoint}`);
  const response = await fetch(`${API_URL}${endpoint}`, {
    headers: {
      'Authorization': `Bearer ${publicAnonKey}`,
      'Content-Type': 'application/json',
    },
    signal,
  });

  console.log(`Response status: ${response.status} ${response.statusText}`);

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`API error response: ${errorText}`);
    throw new Error(`API error (${response.status}): ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  console.log('API response data:', data);
  return data;
}

export async function getAllHelpArticles(signal?: AbortSignal): Promise<HelpArticle[]> {
  const data = await fetchFromAPI('/help-articles', signal);
  return data.articles || [];
}

export async function getHelpArticleById(id: string, signal?: AbortSignal): Promise<HelpArticle | null> {
  try {
    const data = await fetchFromAPI(`/help-articles/${id}`, signal);
    return data.article || null;
  } catch (error: any) {
    // Re-throw AbortError so it can be handled properly by the caller
    if (error.name === 'AbortError') {
      throw error;
    }
    console.error('Error fetching help article:', error);
    return null;
  }
}

export async function getHelpArticlesByCategory(category: string, signal?: AbortSignal): Promise<HelpArticle[]> {
  const data = await fetchFromAPI(`/help-articles/category/${encodeURIComponent(category)}`, signal);
  return data.articles || [];
}

export async function getPopularHelpArticles(signal?: AbortSignal): Promise<HelpArticle[]> {
  const data = await fetchFromAPI('/help-articles/popular', signal);
  return data.articles || [];
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });
}