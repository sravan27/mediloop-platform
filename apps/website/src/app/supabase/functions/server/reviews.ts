/**
 * Reviews Module - Uses PostgreSQL
 * Handles reviews for products and healthcare providers
 */

import * as db from './db.ts';

export interface Review {
  id: string;
  entityId: string; // ID of the product, provider, etc.
  entityType: string; // 'product', 'provider'
  userId: string;
  userName: string;
  userAvatar?: string;
  rating: number; // 1-5
  title?: string;
  comment: string;
  verified: boolean; // Whether the user has purchased/used the item
  helpful: number; // Count of people who found this helpful
  helpfulBy: string[]; // Array of user IDs who marked as helpful
  images?: string[];
  createdAt: string;
  updatedAt: string;
  status?: string;
}

export interface ReviewStats {
  averageRating: number;
  totalReviews: number;
  ratingDistribution: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
}

// Get all reviews for an entity
export async function getReviews(
  entityId: string,
  entityType: string
): Promise<Review[]> {
  try {
    if (entityType === 'product') {
      const reviews = await db.getAll(`
        SELECT 
          id::text,
          product_id as "entityId",
          'product' as "entityType",
          user_id as "userId",
          user_name as "userName",
          rating,
          title,
          comment,
          verified_purchase as verified,
          helpful_count as helpful,
          created_at as "createdAt",
          updated_at as "updatedAt",
          status
        FROM product_reviews
        WHERE product_id = $1 AND status = 'approved'
        ORDER BY created_at DESC
      `, [entityId]);

      // Get helpful_by users for each review
      return await Promise.all(reviews.map(async (review) => {
        const helpfulUsers = await db.getAll(`
          SELECT user_id FROM review_helpfulness
          WHERE review_id = $1 AND is_helpful = true
        `, [review.id]);

        return {
          ...review,
          helpfulBy: helpfulUsers.map((u: any) => u.user_id)
        };
      }));
    } else if (entityType === 'provider') {
      const reviews = await db.getAll(`
        SELECT 
          id::text,
          provider_id as "entityId",
          'provider' as "entityType",
          user_id as "userId",
          user_name as "userName",
          rating,
          title,
          comment,
          verified_visit as verified,
          helpful_count as helpful,
          created_at as "createdAt",
          updated_at as "updatedAt",
          status
        FROM provider_reviews
        WHERE provider_id = $1 AND status = 'approved'
        ORDER BY created_at DESC
      `, [entityId]);

      return reviews.map((review: any) => ({
        ...review,
        helpfulBy: [] // Can be extended later
      }));
    }

    return [];
  } catch (error) {
    console.error('Error fetching reviews:', error);
    throw error;
  }
}

// Get review statistics for an entity
export async function getReviewStats(
  entityId: string,
  entityType: string
): Promise<ReviewStats> {
  try {
    let stats;

    if (entityType === 'product') {
      stats = await db.getOne(`
        SELECT 
          COALESCE(AVG(rating), 0) as average_rating,
          COUNT(*) as total_reviews,
          COUNT(CASE WHEN rating = 5 THEN 1 END) as rating_5,
          COUNT(CASE WHEN rating = 4 THEN 1 END) as rating_4,
          COUNT(CASE WHEN rating = 3 THEN 1 END) as rating_3,
          COUNT(CASE WHEN rating = 2 THEN 1 END) as rating_2,
          COUNT(CASE WHEN rating = 1 THEN 1 END) as rating_1
        FROM product_reviews
        WHERE product_id = $1 AND status = 'approved'
      `, [entityId]);
    } else if (entityType === 'provider') {
      stats = await db.getOne(`
        SELECT 
          COALESCE(AVG(rating), 0) as average_rating,
          COUNT(*) as total_reviews,
          COUNT(CASE WHEN rating = 5 THEN 1 END) as rating_5,
          COUNT(CASE WHEN rating = 4 THEN 1 END) as rating_4,
          COUNT(CASE WHEN rating = 3 THEN 1 END) as rating_3,
          COUNT(CASE WHEN rating = 2 THEN 1 END) as rating_2,
          COUNT(CASE WHEN rating = 1 THEN 1 END) as rating_1
        FROM provider_reviews
        WHERE provider_id = $1 AND status = 'approved'
      `, [entityId]);
    }

    if (!stats) {
      return {
        averageRating: 0,
        totalReviews: 0,
        ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
      };
    }

    return {
      averageRating: parseFloat(stats.average_rating || 0),
      totalReviews: parseInt(stats.total_reviews || 0),
      ratingDistribution: {
        5: parseInt(stats.rating_5 || 0),
        4: parseInt(stats.rating_4 || 0),
        3: parseInt(stats.rating_3 || 0),
        2: parseInt(stats.rating_2 || 0),
        1: parseInt(stats.rating_1 || 0)
      }
    };
  } catch (error) {
    console.error('Error fetching review stats:', error);
    throw error;
  }
}

// Add a new review
export async function addReview(
  entityId: string,
  entityType: string,
  userId: string,
  userName: string,
  rating: number,
  title: string,
  comment: string,
  verified: boolean = false,
  userAvatar?: string,
  images?: string[]
): Promise<Review> {
  try {
    let review;

    if (entityType === 'product') {
      review = await db.insertOne(`
        INSERT INTO product_reviews 
        (product_id, user_id, user_name, rating, title, comment, verified_purchase, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
        RETURNING 
          id::text,
          product_id as "entityId",
          'product' as "entityType",
          user_id as "userId",
          user_name as "userName",
          rating,
          title,
          comment,
          verified_purchase as verified,
          helpful_count as helpful,
          created_at as "createdAt",
          updated_at as "updatedAt",
          status
      `, [entityId, userId, userName, rating, title, comment, verified]);

      // Update product rating
      await db.query(`
        UPDATE products 
        SET rating = (
          SELECT AVG(rating)::numeric(3,2) 
          FROM product_reviews 
          WHERE product_id = $1 AND status = 'approved'
        ),
        review_count = (
          SELECT COUNT(*) 
          FROM product_reviews 
          WHERE product_id = $1 AND status = 'approved'
        )
        WHERE id = $1
      `, [entityId]);
    } else if (entityType === 'provider') {
      review = await db.insertOne(`
        INSERT INTO provider_reviews 
        (provider_id, user_id, user_name, rating, title, comment, verified_visit, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
        RETURNING 
          id::text,
          provider_id as "entityId",
          'provider' as "entityType",
          user_id as "userId",
          user_name as "userName",
          rating,
          title,
          comment,
          verified_visit as verified,
          helpful_count as helpful,
          created_at as "createdAt",
          updated_at as "updatedAt",
          status
      `, [entityId, userId, userName, rating, title, comment, verified]);

      // Update provider rating
      await db.query(`
        UPDATE healthcare_providers 
        SET rating = (
          SELECT AVG(rating)::numeric(3,2) 
          FROM provider_reviews 
          WHERE provider_id = $1 AND status = 'approved'
        ),
        review_count = (
          SELECT COUNT(*) 
          FROM provider_reviews 
          WHERE provider_id = $1 AND status = 'approved'
        )
        WHERE id = $1
      `, [entityId]);
    } else {
      throw new Error(`Unsupported entity type: ${entityType}`);
    }

    return {
      ...review,
      helpfulBy: [],
      images: images || []
    };
  } catch (error) {
    console.error('Error adding review:', error);
    throw error;
  }
}

// Update a review
export async function updateReview(
  entityId: string,
  entityType: string,
  reviewId: string,
  userId: string,
  updates: { rating?: number; title?: string; comment?: string; images?: string[] }
): Promise<Review | null> {
  try {
    const fields = [];
    const values = [];
    let paramCount = 1;

    if (updates.rating !== undefined) {
      fields.push(`rating = $${paramCount}`);
      values.push(updates.rating);
      paramCount++;
    }

    if (updates.title !== undefined) {
      fields.push(`title = $${paramCount}`);
      values.push(updates.title);
      paramCount++;
    }

    if (updates.comment !== undefined) {
      fields.push(`comment = $${paramCount}`);
      values.push(updates.comment);
      paramCount++;
    }

    if (fields.length === 0) {
      return null;
    }

    values.push(reviewId);
    values.push(userId);

    let review;

    if (entityType === 'product') {
      review = await db.updateOne(`
        UPDATE product_reviews 
        SET ${fields.join(', ')}
        WHERE id = $${paramCount}::uuid AND user_id = $${paramCount + 1}
        RETURNING 
          id::text,
          product_id as "entityId",
          'product' as "entityType",
          user_id as "userId",
          user_name as "userName",
          rating,
          title,
          comment,
          verified_purchase as verified,
          helpful_count as helpful,
          created_at as "createdAt",
          updated_at as "updatedAt",
          status
      `, values);
    } else if (entityType === 'provider') {
      review = await db.updateOne(`
        UPDATE provider_reviews 
        SET ${fields.join(', ')}
        WHERE id = $${paramCount}::uuid AND user_id = $${paramCount + 1}
        RETURNING 
          id::text,
          provider_id as "entityId",
          'provider' as "entityType",
          user_id as "userId",
          user_name as "userName",
          rating,
          title,
          comment,
          verified_visit as verified,
          helpful_count as helpful,
          created_at as "createdAt",
          updated_at as "updatedAt",
          status
      `, values);
    }

    if (!review) {
      return null;
    }

    return {
      ...review,
      helpfulBy: [],
      images: updates.images || []
    };
  } catch (error) {
    console.error('Error updating review:', error);
    throw error;
  }
}

// Delete a review
export async function deleteReview(
  entityId: string,
  entityType: string,
  reviewId: string,
  userId: string
): Promise<boolean> {
  try {
    let deleted;

    if (entityType === 'product') {
      deleted = await db.deleteOne(
        'DELETE FROM product_reviews WHERE id = $1::uuid AND user_id = $2',
        [reviewId, userId]
      );
    } else if (entityType === 'provider') {
      deleted = await db.deleteOne(
        'DELETE FROM provider_reviews WHERE id = $1::uuid AND user_id = $2',
        [reviewId, userId]
      );
    } else {
      return false;
    }

    return deleted;
  } catch (error) {
    console.error('Error deleting review:', error);
    throw error;
  }
}

// Mark review as helpful
export async function markReviewHelpful(
  entityId: string,
  entityType: string,
  reviewId: string,
  userId: string
): Promise<Review | null> {
  try {
    if (entityType !== 'product') {
      // Only product reviews support helpfulness for now
      return null;
    }

    // Check if user already marked as helpful
    const existing = await db.getOne(
      'SELECT * FROM review_helpfulness WHERE review_id = $1::uuid AND user_id = $2',
      [reviewId, userId]
    );

    if (existing) {
      // Toggle off
      await db.deleteOne(
        'DELETE FROM review_helpfulness WHERE review_id = $1::uuid AND user_id = $2',
        [reviewId, userId]
      );

      await db.query(
        'UPDATE product_reviews SET helpful_count = GREATEST(0, helpful_count - 1) WHERE id = $1::uuid',
        [reviewId]
      );
    } else {
      // Mark as helpful
      await db.query(
        'INSERT INTO review_helpfulness (review_id, user_id, is_helpful) VALUES ($1::uuid, $2, true)',
        [reviewId, userId]
      );

      await db.query(
        'UPDATE product_reviews SET helpful_count = helpful_count + 1 WHERE id = $1::uuid',
        [reviewId]
      );
    }

    // Return updated review
    const review = await db.getOne(`
      SELECT 
        id::text,
        product_id as "entityId",
        'product' as "entityType",
        user_id as "userId",
        user_name as "userName",
        rating,
        title,
        comment,
        verified_purchase as verified,
        helpful_count as helpful,
        created_at as "createdAt",
        updated_at as "updatedAt",
        status
      FROM product_reviews
      WHERE id = $1::uuid
    `, [reviewId]);

    if (!review) {
      return null;
    }

    const helpfulUsers = await db.getAll(
      'SELECT user_id FROM review_helpfulness WHERE review_id = $1::uuid AND is_helpful = true',
      [reviewId]
    );

    return {
      ...review,
      helpfulBy: helpfulUsers.map((u: any) => u.user_id)
    };
  } catch (error) {
    console.error('Error marking review as helpful:', error);
    throw error;
  }
}

// Get most helpful reviews
export async function getMostHelpfulReviews(
  entityId: string,
  entityType: string,
  limit: number = 3
): Promise<Review[]> {
  try {
    if (entityType === 'product') {
      const reviews = await db.getAll(`
        SELECT 
          id::text,
          product_id as "entityId",
          'product' as "entityType",
          user_id as "userId",
          user_name as "userName",
          rating,
          title,
          comment,
          verified_purchase as verified,
          helpful_count as helpful,
          created_at as "createdAt",
          updated_at as "updatedAt",
          status
        FROM product_reviews
        WHERE product_id = $1 AND status = 'approved'
        ORDER BY helpful_count DESC, created_at DESC
        LIMIT $2
      `, [entityId, limit]);

      return reviews.map((review: any) => ({
        ...review,
        helpfulBy: []
      }));
    } else if (entityType === 'provider') {
      const reviews = await db.getAll(`
        SELECT 
          id::text,
          provider_id as "entityId",
          'provider' as "entityType",
          user_id as "userId",
          user_name as "userName",
          rating,
          title,
          comment,
          verified_visit as verified,
          helpful_count as helpful,
          created_at as "createdAt",
          updated_at as "updatedAt",
          status
        FROM provider_reviews
        WHERE provider_id = $1 AND status = 'approved'
        ORDER BY helpful_count DESC, created_at DESC
        LIMIT $2
      `, [entityId, limit]);

      return reviews.map((review: any) => ({
        ...review,
        helpfulBy: []
      }));
    }

    return [];
  } catch (error) {
    console.error('Error fetching most helpful reviews:', error);
    throw error;
  }
}
