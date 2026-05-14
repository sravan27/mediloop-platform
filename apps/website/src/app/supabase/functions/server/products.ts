/**
 * Products API Module - E-commerce/Pharmacy
 * Uses PostgreSQL for products, reviews, and shopping lists
 */

import * as db from './db.ts';

// Product interface
export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  subcategory?: string;
  price: number;
  original_price?: number;
  currency: string;
  brand?: string;
  manufacturer?: string;
  ingredients?: string[];
  dosage_form?: string;
  strength?: string;
  image_url?: string;
  images?: string[];
  in_stock: boolean;
  stock_quantity: number;
  requires_prescription: boolean;
  rating: number;
  review_count: number;
  tags?: string[];
  meta_title?: string;
  meta_description?: string;
  status: 'active' | 'inactive' | 'out_of_stock';
  created_at: string;
  updated_at: string;
}

// Get all products with filtering and pagination
export async function getProducts(filters: {
  category?: string;
  subcategory?: string;
  search?: string;
  requiresPrescription?: boolean;
  inStock?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}) {
  try {
    let query = 'SELECT * FROM products WHERE status = $1';
    const params: any[] = ['active'];
    let paramCount = 1;

    // Apply filters
    if (filters.category) {
      paramCount++;
      query += ` AND category = $${paramCount}`;
      params.push(filters.category);
    }

    if (filters.subcategory) {
      paramCount++;
      query += ` AND subcategory = $${paramCount}`;
      params.push(filters.subcategory);
    }

    if (filters.search) {
      paramCount++;
      query += ` AND (name ILIKE $${paramCount} OR description ILIKE $${paramCount})`;
      params.push(`%${filters.search}%`);
    }

    if (filters.requiresPrescription !== undefined) {
      paramCount++;
      query += ` AND requires_prescription = $${paramCount}`;
      params.push(filters.requiresPrescription);
    }

    if (filters.inStock !== undefined) {
      paramCount++;
      query += ` AND in_stock = $${paramCount}`;
      params.push(filters.inStock);
    }

    if (filters.minPrice !== undefined) {
      paramCount++;
      query += ` AND price >= $${paramCount}`;
      params.push(filters.minPrice);
    }

    if (filters.maxPrice !== undefined) {
      paramCount++;
      query += ` AND price <= $${paramCount}`;
      params.push(filters.maxPrice);
    }

    // Add sorting
    const sortBy = filters.sortBy || 'created_at';
    const order = filters.order === 'asc' ? 'ASC' : 'DESC';
    query += ` ORDER BY ${sortBy} ${order}`;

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

    const products = await db.getAll(query, params);

    return {
      products,
      pagination: {
        total,
        limit: filters.limit,
        offset: filters.offset || 0,
        hasMore: filters.limit && filters.offset ? filters.offset + filters.limit < total : false
      }
    };
  } catch (error) {
    console.error('Error fetching products:', error);
    throw error;
  }
}

// Get product by ID or slug
export async function getProduct(identifier: string) {
  try {
    // Try by ID first, then by slug
    let product = await db.getOne('SELECT * FROM products WHERE id = $1 AND status = $2', [identifier, 'active']);
    
    if (!product) {
      product = await db.getOne('SELECT * FROM products WHERE slug = $1 AND status = $2', [identifier, 'active']);
    }

    return product;
  } catch (error) {
    console.error('Error fetching product:', error);
    throw error;
  }
}

// Create product
export async function createProduct(productData: Partial<Product>) {
  try {
    const productId = `prod_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const slug = productData.slug || productData.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const product = await db.insertOne(`
      INSERT INTO products 
      (id, name, slug, description, category, subcategory, price, original_price, 
       currency, brand, manufacturer, ingredients, dosage_form, strength, image_url, 
       images, in_stock, stock_quantity, requires_prescription, tags, 
       meta_title, meta_description, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
      RETURNING *
    `, [
      productId,
      productData.name,
      slug,
      productData.description,
      productData.category,
      productData.subcategory || null,
      productData.price,
      productData.original_price || null,
      productData.currency || 'EUR',
      productData.brand || null,
      productData.manufacturer || null,
      JSON.stringify(productData.ingredients || []),
      productData.dosage_form || null,
      productData.strength || null,
      productData.image_url || null,
      JSON.stringify(productData.images || []),
      productData.in_stock !== undefined ? productData.in_stock : true,
      productData.stock_quantity || 0,
      productData.requires_prescription || false,
      JSON.stringify(productData.tags || []),
      productData.meta_title || null,
      productData.meta_description || null,
      productData.status || 'active'
    ]);

    return product;
  } catch (error) {
    console.error('Error creating product:', error);
    throw error;
  }
}

// Update product
export async function updateProduct(productId: string, updates: Partial<Product>) {
  try {
    const fields = [];
    const values = [];
    let paramCount = 1;

    const allowedFields = [
      'name', 'slug', 'description', 'category', 'subcategory', 'price', 
      'original_price', 'currency', 'brand', 'manufacturer', 'ingredients',
      'dosage_form', 'strength', 'image_url', 'images', 'in_stock', 
      'stock_quantity', 'requires_prescription', 'tags', 'meta_title', 
      'meta_description', 'status'
    ];

    for (const field of allowedFields) {
      if (updates[field as keyof Product] !== undefined) {
        fields.push(`${field} = $${paramCount}`);
        const value = updates[field as keyof Product];
        // Handle arrays as JSON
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

    values.push(productId);
    const product = await db.updateOne(`
      UPDATE products 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `, values);

    return product;
  } catch (error) {
    console.error('Error updating product:', error);
    throw error;
  }
}

// Delete product
export async function deleteProduct(productId: string) {
  try {
    return await db.deleteOne('DELETE FROM products WHERE id = $1', [productId]);
  } catch (error) {
    console.error('Error deleting product:', error);
    throw error;
  }
}

// Get product reviews
export async function getProductReviews(productId: string, limit?: number) {
  try {
    let query = 'SELECT * FROM product_reviews WHERE product_id = $1 AND status = $2 ORDER BY created_at DESC';
    const params: any[] = [productId, 'approved'];

    if (limit) {
      query += ` LIMIT $3`;
      params.push(limit);
    }

    return await db.getAll(query, params);
  } catch (error) {
    console.error('Error fetching product reviews:', error);
    throw error;
  }
}

// Add product review
export async function addProductReview(
  productId: string,
  userId: string,
  userName: string,
  rating: number,
  title?: string,
  comment?: string,
  verifiedPurchase: boolean = false
) {
  try {
    const review = await db.insertOne(`
      INSERT INTO product_reviews 
      (product_id, user_id, user_name, rating, title, comment, verified_purchase, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [productId, userId, userName, rating, title || null, comment || '', verifiedPurchase, 'pending']);

    // Update product rating and review count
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
    `, [productId]);

    return review;
  } catch (error) {
    console.error('Error adding product review:', error);
    throw error;
  }
}

// Get shopping lists for user
export async function getUserShoppingLists(userId: string) {
  try {
    const lists = await db.getAll(`
      SELECT 
        sl.*,
        COUNT(li.id) as item_count
      FROM shopping_lists sl
      LEFT JOIN list_items li ON sl.id = li.list_id
      WHERE sl.user_id = $1
      GROUP BY sl.id
      ORDER BY sl.is_default DESC, sl.created_at DESC
    `, [userId]);

    return lists;
  } catch (error) {
    console.error('Error fetching shopping lists:', error);
    throw error;
  }
}

// Get shopping list with items
export async function getShoppingListWithItems(listId: string, userId: string) {
  try {
    const list = await db.getOne(`
      SELECT * FROM shopping_lists WHERE id = $1 AND user_id = $2
    `, [listId, userId]);

    if (!list) {
      return null;
    }

    const items = await db.getAll(`
      SELECT 
        li.*,
        p.name as product_name,
        p.price as product_price,
        p.image_url as product_image,
        p.in_stock as product_in_stock
      FROM list_items li
      JOIN products p ON li.product_id = p.id
      WHERE li.list_id = $1
      ORDER BY li.added_at DESC
    `, [listId]);

    return {
      ...list,
      items
    };
  } catch (error) {
    console.error('Error fetching shopping list:', error);
    throw error;
  }
}

// Create shopping list
export async function createShoppingList(
  userId: string,
  name: string,
  description?: string,
  icon?: string,
  isDefault: boolean = false
) {
  try {
    const listId = `list_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    // If setting as default, remove default from other lists
    if (isDefault) {
      await db.query('UPDATE shopping_lists SET is_default = false WHERE user_id = $1', [userId]);
    }

    const list = await db.insertOne(`
      INSERT INTO shopping_lists 
      (id, user_id, name, description, icon, is_default)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [listId, userId, name, description || null, icon || '📝', isDefault]);

    return list;
  } catch (error) {
    console.error('Error creating shopping list:', error);
    throw error;
  }
}

// Add item to shopping list
export async function addItemToList(
  listId: string,
  productId: string,
  quantity: number = 1,
  notes?: string
) {
  try {
    const item = await db.insertOne(`
      INSERT INTO list_items (list_id, product_id, quantity, notes)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (list_id, product_id) 
      DO UPDATE SET quantity = list_items.quantity + $3, notes = $4
      RETURNING *
    `, [listId, productId, quantity, notes || null]);

    // Update list item count
    await db.query(`
      UPDATE shopping_lists 
      SET item_count = (SELECT COUNT(*) FROM list_items WHERE list_id = $1)
      WHERE id = $1
    `, [listId]);

    return item;
  } catch (error) {
    console.error('Error adding item to list:', error);
    throw error;
  }
}

// Remove item from shopping list
export async function removeItemFromList(listId: string, productId: string) {
  try {
    const deleted = await db.deleteOne(
      'DELETE FROM list_items WHERE list_id = $1 AND product_id = $2',
      [listId, productId]
    );

    // Update list item count
    await db.query(`
      UPDATE shopping_lists 
      SET item_count = (SELECT COUNT(*) FROM list_items WHERE list_id = $1)
      WHERE id = $1
    `, [listId]);

    return deleted;
  } catch (error) {
    console.error('Error removing item from list:', error);
    throw error;
  }
}

// Delete shopping list
export async function deleteShoppingList(listId: string, userId: string) {
  try {
    return await db.deleteOne(
      'DELETE FROM shopping_lists WHERE id = $1 AND user_id = $2',
      [listId, userId]
    );
  } catch (error) {
    console.error('Error deleting shopping list:', error);
    throw error;
  }
}
