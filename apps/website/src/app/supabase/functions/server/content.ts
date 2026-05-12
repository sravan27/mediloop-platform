/**
 * Content Management API Module - Articles and Press Releases
 * Uses PostgreSQL for content storage
 */

import * as db from './db.ts';

// Article interface
export interface Article {
  id: string;
  slug: string;
  category: string;
  title: string;
  excerpt: string;
  content: string;
  author?: string;
  read_time?: number;
  tags?: string[];
  views: number;
  helpful_count: number;
  not_helpful_count: number;
  status: 'draft' | 'published' | 'archived';
  created_at: string;
  updated_at: string;
}

// Press Release interface
export interface PressRelease {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  author?: string;
  category?: string;
  featured_image_url?: string;
  tags?: string[];
  status: 'draft' | 'published' | 'archived';
  published_at?: string;
  created_at: string;
  updated_at: string;
}

// =====================================================
// ARTICLES
// =====================================================

// Get all articles with filtering
export async function getArticles(filters: {
  category?: string;
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
}) {
  try {
    let query = 'SELECT * FROM articles WHERE 1=1';
    const params: any[] = [];
    let paramCount = 0;

    if (filters.category) {
      paramCount++;
      query += ` AND category = $${paramCount}`;
      params.push(filters.category);
    }

    if (filters.status) {
      paramCount++;
      query += ` AND status = $${paramCount}`;
      params.push(filters.status);
    } else {
      // Default to published only if status not specified
      paramCount++;
      query += ` AND status = $${paramCount}`;
      params.push('published');
    }

    if (filters.search) {
      paramCount++;
      query += ` AND (title ILIKE $${paramCount} OR content ILIKE $${paramCount})`;
      params.push(`%${filters.search}%`);
    }

    query += ' ORDER BY created_at DESC';

    // Get total count
    const countQuery = query.replace('SELECT *', 'SELECT COUNT(*) as total');
    const countResult = await db.getOne(countQuery, params);
    const total = parseInt(countResult?.total || '0');

    // Add pagination
    if (filters.limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(filters.limit);
    }

    if (filters.offset) {
      paramCount++;
      query += ` OFFSET $${paramCount}`;
      params.push(filters.offset);
    }

    const articles = await db.getAll(query, params);

    return {
      articles,
      pagination: {
        total,
        limit: filters.limit,
        offset: filters.offset || 0
      }
    };
  } catch (error) {
    console.error('Error fetching articles:', error);
    throw error;
  }
}

// Get article by ID or slug
export async function getArticle(identifier: string) {
  try {
    // Try by ID first, then by slug
    let article = await db.getOne('SELECT * FROM articles WHERE id = $1 AND status = $2', [identifier, 'published']);
    
    if (!article) {
      article = await db.getOne('SELECT * FROM articles WHERE slug = $1 AND status = $2', [identifier, 'published']);
    }

    if (article) {
      // Increment view count
      await db.query('UPDATE articles SET views = views + 1 WHERE id = $1', [article.id]);
      article.views = (article.views || 0) + 1;
    }

    return article;
  } catch (error) {
    console.error('Error fetching article:', error);
    throw error;
  }
}

// Get articles by category
export async function getArticlesByCategory(category: string, limit?: number) {
  try {
    let query = 'SELECT * FROM articles WHERE category = $1 AND status = $2 ORDER BY created_at DESC';
    const params: any[] = [category, 'published'];

    if (limit) {
      query += ` LIMIT $3`;
      params.push(limit);
    }

    return await db.getAll(query, params);
  } catch (error) {
    console.error('Error fetching articles by category:', error);
    throw error;
  }
}

// Create article
export async function createArticle(articleData: Partial<Article>) {
  try {
    const articleId = `article_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const slug = articleData.slug || articleData.title?.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const article = await db.insertOne(`
      INSERT INTO articles 
      (id, slug, category, title, excerpt, content, author, read_time, tags, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `, [
      articleId,
      slug,
      articleData.category,
      articleData.title,
      articleData.excerpt,
      articleData.content,
      articleData.author || null,
      articleData.read_time || null,
      JSON.stringify(articleData.tags || []),
      articleData.status || 'draft'
    ]);

    return article;
  } catch (error) {
    console.error('Error creating article:', error);
    throw error;
  }
}

// Update article
export async function updateArticle(articleId: string, updates: Partial<Article>) {
  try {
    const fields = [];
    const values = [];
    let paramCount = 1;

    const allowedFields = ['title', 'slug', 'category', 'excerpt', 'content', 'author', 'read_time', 'tags', 'status'];

    for (const field of allowedFields) {
      if (updates[field as keyof Article] !== undefined) {
        fields.push(`${field} = $${paramCount}`);
        const value = updates[field as keyof Article];
        if (Array.isArray(value)) {
          values.push(JSON.stringify(value));
        } else {
          values.push(value);
        }
        paramCount++;
      }
    }

    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    values.push(articleId);
    return await db.updateOne(`
      UPDATE articles 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `, values);
  } catch (error) {
    console.error('Error updating article:', error);
    throw error;
  }
}

// Delete article
export async function deleteArticle(articleId: string) {
  try {
    return await db.deleteOne('DELETE FROM articles WHERE id = $1', [articleId]);
  } catch (error) {
    console.error('Error deleting article:', error);
    throw error;
  }
}

// Mark article as helpful
export async function markArticleHelpful(articleId: string, userId: string, isHelpful: boolean) {
  try {
    // Check if user already provided feedback
    const existing = await db.getOne(
      'SELECT * FROM article_feedback WHERE article_id = $1 AND user_id = $2',
      [articleId, userId]
    );

    if (existing) {
      // Update existing feedback
      await db.query(
        'UPDATE article_feedback SET is_helpful = $3 WHERE article_id = $1 AND user_id = $2',
        [articleId, userId, isHelpful]
      );

      // Recalculate counts
      await db.query(`
        UPDATE articles 
        SET helpful_count = (SELECT COUNT(*) FROM article_feedback WHERE article_id = $1 AND is_helpful = true),
            not_helpful_count = (SELECT COUNT(*) FROM article_feedback WHERE article_id = $1 AND is_helpful = false)
        WHERE id = $1
      `, [articleId]);
    } else {
      // Insert new feedback
      await db.query(
        'INSERT INTO article_feedback (article_id, user_id, is_helpful) VALUES ($1, $2, $3)',
        [articleId, userId, isHelpful]
      );

      // Increment appropriate counter
      if (isHelpful) {
        await db.query('UPDATE articles SET helpful_count = helpful_count + 1 WHERE id = $1', [articleId]);
      } else {
        await db.query('UPDATE articles SET not_helpful_count = not_helpful_count + 1 WHERE id = $1', [articleId]);
      }
    }

    return await getArticle(articleId);
  } catch (error) {
    console.error('Error marking article as helpful:', error);
    throw error;
  }
}

// =====================================================
// PRESS RELEASES
// =====================================================

// Get all press releases
export async function getPressReleases(filters: {
  category?: string;
  status?: string;
  limit?: number;
  offset?: number;
}) {
  try {
    let query = 'SELECT * FROM press_releases WHERE 1=1';
    const params: any[] = [];
    let paramCount = 0;

    if (filters.category) {
      paramCount++;
      query += ` AND category = $${paramCount}`;
      params.push(filters.category);
    }

    if (filters.status) {
      paramCount++;
      query += ` AND status = $${paramCount}`;
      params.push(filters.status);
    } else {
      // Default to published only
      paramCount++;
      query += ` AND status = $${paramCount}`;
      params.push('published');
    }

    query += ' ORDER BY published_at DESC';

    // Get total count
    const countQuery = query.replace('SELECT *', 'SELECT COUNT(*) as total');
    const countResult = await db.getOne(countQuery, params);
    const total = parseInt(countResult?.total || '0');

    // Add pagination
    if (filters.limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(filters.limit);
    }

    if (filters.offset) {
      paramCount++;
      query += ` OFFSET $${paramCount}`;
      params.push(filters.offset);
    }

    const releases = await db.getAll(query, params);

    return {
      releases,
      pagination: {
        total,
        limit: filters.limit,
        offset: filters.offset || 0
      }
    };
  } catch (error) {
    console.error('Error fetching press releases:', error);
    throw error;
  }
}

// Get press release by ID or slug
export async function getPressRelease(identifier: string) {
  try {
    // Try by ID first, then by slug
    let release = await db.getOne('SELECT * FROM press_releases WHERE id = $1 AND status = $2', [identifier, 'published']);
    
    if (!release) {
      release = await db.getOne('SELECT * FROM press_releases WHERE slug = $1 AND status = $2', [identifier, 'published']);
    }

    return release;
  } catch (error) {
    console.error('Error fetching press release:', error);
    throw error;
  }
}

// Create press release
export async function createPressRelease(releaseData: Partial<PressRelease>) {
  try {
    const releaseId = `press_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const slug = releaseData.slug || releaseData.title?.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const release = await db.insertOne(`
      INSERT INTO press_releases 
      (id, slug, title, excerpt, content, author, category, featured_image_url, tags, status, published_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `, [
      releaseId,
      slug,
      releaseData.title,
      releaseData.excerpt,
      releaseData.content,
      releaseData.author || null,
      releaseData.category || null,
      releaseData.featured_image_url || null,
      JSON.stringify(releaseData.tags || []),
      releaseData.status || 'draft',
      releaseData.published_at || null
    ]);

    return release;
  } catch (error) {
    console.error('Error creating press release:', error);
    throw error;
  }
}

// Update press release
export async function updatePressRelease(releaseId: string, updates: Partial<PressRelease>) {
  try {
    const fields = [];
    const values = [];
    let paramCount = 1;

    const allowedFields = ['title', 'slug', 'excerpt', 'content', 'author', 'category', 
      'featured_image_url', 'tags', 'status', 'published_at'];

    for (const field of allowedFields) {
      if (updates[field as keyof PressRelease] !== undefined) {
        fields.push(`${field} = $${paramCount}`);
        const value = updates[field as keyof PressRelease];
        if (Array.isArray(value)) {
          values.push(JSON.stringify(value));
        } else {
          values.push(value);
        }
        paramCount++;
      }
    }

    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    values.push(releaseId);
    return await db.updateOne(`
      UPDATE press_releases 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `, values);
  } catch (error) {
    console.error('Error updating press release:', error);
    throw error;
  }
}

// Delete press release
export async function deletePressRelease(releaseId: string) {
  try {
    return await db.deleteOne('DELETE FROM press_releases WHERE id = $1', [releaseId]);
  } catch (error) {
    console.error('Error deleting press release:', error);
    throw error;
  }
}
