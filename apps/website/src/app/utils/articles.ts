import { projectId, publicAnonKey } from './supabase/info';

export interface Article {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  author: string;
  authorRole: string;
  authorImage: string;
  category: string;
  readTime: string;
  publishedDate: string;
  image: string;
  tags: string[];
  featured: boolean;
  likes?: number;
  averageRating?: number;
  totalRatings?: number;
}

const API_URL = `https://${projectId}.supabase.co/functions/v1/make-server-0d065801`;

async function fetchFromAPI(endpoint: string, signal?: AbortSignal) {
  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      headers: {
        'Authorization': `Bearer ${publicAnonKey}`,
        'Content-Type': 'application/json',
      },
      signal,
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.statusText}`);
    }

    const data = await response.json();

    return data;
  } catch (error: any) {
    // Silently handle AbortError - it's expected during navigation
    if (error.name === 'AbortError' || signal?.aborted) {
      throw error; // Re-throw to be handled by caller
    }
    throw error;
  }
}

export async function getAllArticles(signal?: AbortSignal): Promise<Article[]> {
  try {
    const data = await fetchFromAPI('/articles', signal);
    return data.articles || [];
  } catch (error: any) {
    // Silently ignore AbortError
    if (error.name === 'AbortError' || signal?.aborted) {
      return [];
    }
    console.error('Error fetching articles:', error);
    return [];
  }
}

export async function getArticleById(id: string, signal?: AbortSignal): Promise<Article | null> {
  try {
    const data = await fetchFromAPI(`/articles/${id}`, signal);
    return data.article || null;
  } catch (error: any) {
    // Silently ignore AbortError
    if (error.name === 'AbortError' || signal?.aborted) {
      return null;
    }
    console.error('Error fetching article:', error);
    return null;
  }
}

export async function getArticlesByCategory(category: string, signal?: AbortSignal): Promise<Article[]> {
  try {
    const data = await fetchFromAPI(`/articles/category/${encodeURIComponent(category)}`, signal);
    return data.articles || [];
  } catch (error: any) {
    // Silently ignore AbortError
    if (error.name === 'AbortError' || signal?.aborted) {
      return [];
    }
    console.error('Error fetching articles by category:', error);
    return [];
  }
}

export async function getFeaturedArticles(signal?: AbortSignal): Promise<Article[]> {
  try {
    const data = await fetchFromAPI('/articles/featured', signal);
    return data.articles || [];
  } catch (error: any) {
    // Silently ignore AbortError
    if (error.name === 'AbortError' || signal?.aborted) {
      return [];
    }
    console.error('Error fetching featured articles:', error);
    return [];
  }
}

export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - date.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
  
  return date.toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });
}