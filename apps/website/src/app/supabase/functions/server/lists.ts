/**
 * Shopping Lists Module - Uses PostgreSQL
 */

import * as db from './db.ts';

export interface ProductListItem {
  id: string;
  name: string;
  price: number;
  image: string;
  category: string;
  addedAt: string;
  quantity?: number;
  notes?: string;
}

export interface ProductList {
  id: string;
  userId: string;
  name: string;
  description?: string;
  products: ProductListItem[];
  createdAt: string;
  updatedAt: string;
  isDefault?: boolean;
  itemCount?: number;
}

// Get all lists for a user
export async function getUserLists(userId: string): Promise<ProductList[]> {
  try {
    const lists = await db.getAll(`
      SELECT 
        sl.*,
        sl.user_id as "userId",
        sl.is_default as "isDefault",
        sl.item_count as "itemCount",
        sl.created_at as "createdAt",
        sl.updated_at as "updatedAt"
      FROM shopping_lists sl
      WHERE sl.user_id = $1
      ORDER BY sl.is_default DESC, sl.created_at DESC
    `, [userId]);

    // For each list, get the products
    const listsWithProducts = await Promise.all(
      lists.map(async (list) => {
        const items = await db.getAll(`
          SELECT 
            li.product_id as id,
            p.name,
            p.price,
            p.image_url as image,
            p.category,
            li.quantity,
            li.notes,
            li.added_at as "addedAt"
          FROM list_items li
          JOIN products p ON li.product_id = p.id
          WHERE li.list_id = $1
          ORDER BY li.added_at DESC
        `, [list.id]);

        return {
          ...list,
          products: items || []
        };
      })
    );

    return listsWithProducts;
  } catch (error) {
    console.error('Error fetching user lists:', error);
    throw error;
  }
}

// Get a specific list by ID
export async function getListById(userId: string, listId: string): Promise<ProductList | null> {
  try {
    const list = await db.getOne(`
      SELECT 
        sl.*,
        sl.user_id as "userId",
        sl.is_default as "isDefault",
        sl.item_count as "itemCount",
        sl.created_at as "createdAt",
        sl.updated_at as "updatedAt"
      FROM shopping_lists sl
      WHERE sl.id = $1 AND sl.user_id = $2
    `, [listId, userId]);

    if (!list) {
      return null;
    }

    // Get products for this list
    const items = await db.getAll(`
      SELECT 
        li.product_id as id,
        p.name,
        p.price,
        p.image_url as image,
        p.category,
        li.quantity,
        li.notes,
        li.added_at as "addedAt"
      FROM list_items li
      JOIN products p ON li.product_id = p.id
      WHERE li.list_id = $1
      ORDER BY li.added_at DESC
    `, [listId]);

    return {
      ...list,
      products: items || []
    };
  } catch (error) {
    console.error('Error fetching list by ID:', error);
    throw error;
  }
}

// Create a new list
export async function createList(
  userId: string,
  name: string,
  description?: string,
  isDefault = false
): Promise<ProductList> {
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
      RETURNING *,
        user_id as "userId",
        is_default as "isDefault",
        item_count as "itemCount",
        created_at as "createdAt",
        updated_at as "updatedAt"
    `, [listId, userId, name, description || null, '📝', isDefault]);

    return {
      ...list,
      products: []
    };
  } catch (error) {
    console.error('Error creating list:', error);
    throw error;
  }
}

// Update a list (name, description)
export async function updateList(
  userId: string,
  listId: string,
  updates: { name?: string; description?: string }
): Promise<ProductList | null> {
  try {
    const fields = [];
    const values = [];
    let paramCount = 1;

    if (updates.name !== undefined) {
      fields.push(`name = $${paramCount}`);
      values.push(updates.name);
      paramCount++;
    }

    if (updates.description !== undefined) {
      fields.push(`description = $${paramCount}`);
      values.push(updates.description);
      paramCount++;
    }

    if (fields.length === 0) {
      return await getListById(userId, listId);
    }

    values.push(listId);
    values.push(userId);

    const list = await db.updateOne(`
      UPDATE shopping_lists 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount} AND user_id = $${paramCount + 1}
      RETURNING *,
        user_id as "userId",
        is_default as "isDefault",
        item_count as "itemCount",
        created_at as "createdAt",
        updated_at as "updatedAt"
    `, values);

    if (!list) {
      return null;
    }

    // Get products for this list
    const items = await db.getAll(`
      SELECT 
        li.product_id as id,
        p.name,
        p.price,
        p.image_url as image,
        p.category,
        li.quantity,
        li.notes,
        li.added_at as "addedAt"
      FROM list_items li
      JOIN products p ON li.product_id = p.id
      WHERE li.list_id = $1
      ORDER BY li.added_at DESC
    `, [listId]);

    return {
      ...list,
      products: items || []
    };
  } catch (error) {
    console.error('Error updating list:', error);
    throw error;
  }
}

// Delete a list
export async function deleteList(userId: string, listId: string): Promise<boolean> {
  try {
    const deleted = await db.deleteOne(
      'DELETE FROM shopping_lists WHERE id = $1 AND user_id = $2',
      [listId, userId]
    );
    return deleted;
  } catch (error) {
    console.error('Error deleting list:', error);
    throw error;
  }
}

// Add product to list
export async function addProductToList(
  userId: string,
  listId: string,
  product: ProductListItem
): Promise<ProductList | null> {
  try {
    // Verify list belongs to user
    const list = await db.getOne(
      'SELECT * FROM shopping_lists WHERE id = $1 AND user_id = $2',
      [listId, userId]
    );

    if (!list) {
      return null;
    }

    // Add or update item in list
    await db.query(`
      INSERT INTO list_items (list_id, product_id, quantity, notes)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (list_id, product_id) 
      DO UPDATE SET 
        quantity = list_items.quantity + $3,
        notes = COALESCE($4, list_items.notes)
    `, [listId, product.id, product.quantity || 1, product.notes || null]);

    // Update list item count
    await db.query(`
      UPDATE shopping_lists 
      SET item_count = (SELECT COUNT(*) FROM list_items WHERE list_id = $1)
      WHERE id = $1
    `, [listId]);

    // Return updated list
    return await getListById(userId, listId);
  } catch (error) {
    console.error('Error adding product to list:', error);
    throw error;
  }
}

// Remove product from list
export async function removeProductFromList(
  userId: string,
  listId: string,
  productId: string
): Promise<ProductList | null> {
  try {
    // Verify list belongs to user
    const list = await db.getOne(
      'SELECT * FROM shopping_lists WHERE id = $1 AND user_id = $2',
      [listId, userId]
    );

    if (!list) {
      return null;
    }

    // Remove item from list
    await db.deleteOne(
      'DELETE FROM list_items WHERE list_id = $1 AND product_id = $2',
      [listId, productId]
    );

    // Update list item count
    await db.query(`
      UPDATE shopping_lists 
      SET item_count = (SELECT COUNT(*) FROM list_items WHERE list_id = $1)
      WHERE id = $1
    `, [listId]);

    // Return updated list
    return await getListById(userId, listId);
  } catch (error) {
    console.error('Error removing product from list:', error);
    throw error;
  }
}

// Initialize default wishlist for a user if it doesn't exist
export async function initializeDefaultWishlist(userId: string): Promise<ProductList> {
  try {
    // Check if user already has a default wishlist
    const existingDefault = await db.getOne(`
      SELECT 
        sl.*,
        sl.user_id as "userId",
        sl.is_default as "isDefault",
        sl.item_count as "itemCount",
        sl.created_at as "createdAt",
        sl.updated_at as "updatedAt"
      FROM shopping_lists sl
      WHERE sl.user_id = $1 AND sl.is_default = true
    `, [userId]);

    if (existingDefault) {
      // Get products for this list
      const items = await db.getAll(`
        SELECT 
          li.product_id as id,
          p.name,
          p.price,
          p.image_url as image,
          p.category,
          li.quantity,
          li.notes,
          li.added_at as "addedAt"
        FROM list_items li
        JOIN products p ON li.product_id = p.id
        WHERE li.list_id = $1
        ORDER BY li.added_at DESC
      `, [existingDefault.id]);

      return {
        ...existingDefault,
        products: items || []
      };
    }

    // Create new default wishlist
    return await createList(userId, "My Wishlist", "Save your favorite products here", true);
  } catch (error) {
    console.error('Error initializing default wishlist:', error);
    throw error;
  }
}

// Get products count across all lists
export async function getListsStats(userId: string): Promise<{
  totalLists: number;
  totalProducts: number;
}> {
  try {
    const result = await db.getOne(`
      SELECT 
        COUNT(DISTINCT sl.id) as total_lists,
        COALESCE(SUM(sl.item_count), 0) as total_products
      FROM shopping_lists sl
      WHERE sl.user_id = $1
    `, [userId]);

    return {
      totalLists: parseInt(result?.total_lists || '0'),
      totalProducts: parseInt(result?.total_products || '0'),
    };
  } catch (error) {
    console.error('Error fetching lists stats:', error);
    throw error;
  }
}
