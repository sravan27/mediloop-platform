import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import jobsApp from "./jobs.ts";
import * as press from "./press.ts";
import * as kv from "./kv_store.tsx";
import * as jobApplicationDrafts from "./jobApplicationDrafts.ts";
import * as recruitment from "./recruitment.ts";
import hrApp from "./hr.ts";
import * as articles from "./articles.ts";
import * as helpArticles from "./helpArticles.ts";
import * as lists from "./lists.ts";
import * as reviews from "./reviews.ts";
import * as providers from "./providers.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as db from "./db.ts";

const app = new Hono();

// Test database connection on startup (updated environment variables)
db.testConnection().then((success) => {
  if (success) {
    console.log('✅ Database connection successful');
  } else {
    console.error('❌ Database connection failed - check DATABASE_URL or SUPABASE_DB_URL');
  }
}).catch((error) => {
  console.error('❌ Database connection error:', error);
});

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Health check endpoint
app.get("/make-server-0d065801/health", (c) => {
  return c.json({ status: "ok" });
});

// Test endpoints for database diagnostics
app.get("/make-server-0d065801/test-db-env", (c) => {
  const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
  
  if (!dbUrl) {
    return c.json({
      hasEnvVar: false,
      message: "DATABASE_URL environment variable is not set"
    });
  }
  
  // Check format (don't expose the actual password)
  const isPostgres = dbUrl.startsWith('postgresql://');
  
  return c.json({
    hasEnvVar: true,
    format: isPostgres ? 'PostgreSQL connection string' : 'Unknown format',
    length: dbUrl.length
  });
});

app.get("/make-server-0d065801/test-db-connection", async (c) => {
  const startTime = Date.now();
  
  try {
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    
    if (!dbUrl) {
      return c.json({
        success: false,
        error: "DATABASE_URL environment variable is not set"
      });
    }
    
    // Show connection string format (hide password for security)
    const maskedUrl = dbUrl.replace(/:([^@]+)@/, ':***HIDDEN***@');
    console.log('Using DATABASE_URL:', maskedUrl);
    
    // Test connection
    const result = await db.testConnection();
    
    if (!result) {
      return c.json({
        success: false,
        error: "Database connection failed. Please check your credentials (especially password) in DATABASE_URL.",
        debugInfo: {
          connectionStringFormat: maskedUrl,
          hint: "Check if password has special characters that need URL encoding"
        }
      });
    }
    
    // Get server version
    const versionResult = await db.query('SELECT version()');
    const version = versionResult.rows[0]?.version || 'Unknown';
    
    const responseTime = Date.now() - startTime;
    
    return c.json({
      success: true,
      version: version.split(',')[0], // Just the main version info
      responseTime: `${responseTime}ms`,
      debugInfo: {
        connectionStringFormat: maskedUrl
      }
    });
  } catch (error: any) {
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    const maskedUrl = dbUrl ? dbUrl.replace(/:([^@]+)@/, ':***HIDDEN***@') : 'NOT SET';
    
    return c.json({
      success: false,
      error: `Connection error: ${error.message}`,
      errorCode: error.code,
      debugInfo: {
        connectionStringFormat: maskedUrl,
        errorDetails: error.message
      }
    });
  }
});

app.get("/make-server-0d065801/test-db-tables", async (c) => {
  try {
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    
    if (!dbUrl) {
      return c.json({
        success: false,
        error: "DATABASE_URL environment variable is not set"
      });
    }
    
    // Get list of tables
    const result = await db.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);
    
    const tables = result.rows.map((row: any) => row.table_name);
    
    return c.json({
      success: true,
      tables: tables,
      count: tables.length
    });
  } catch (error: any) {
    return c.json({
      success: false,
      error: `Query error: ${error.message}`
    });
  }
});

// Database diagnostic endpoint
app.get("/make-server-0d065801/db-status", async (c) => {
  try {
    const hasUrl = !!(Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL'));
    
    if (!hasUrl) {
      return c.json({
        status: "error",
        message: "DATABASE_URL not set",
        details: "Set DATABASE_URL or SUPABASE_DB_URL environment variable",
        connected: false
      });
    }

    // Test connection
    const testResult = await db.testConnection();
    
    if (!testResult) {
      return c.json({
        status: "error",
        message: "Database connection failed",
        details: "Check your DATABASE_URL credentials",
        connected: false
      });
    }

    // Check if tables exist
    const tablesResult = await db.query(`
      SELECT COUNT(*) as table_count 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
    `);
    
    const tableCount = parseInt(tablesResult.rows[0]?.table_count || '0');
    const expectedTables = 17;
    
    if (tableCount === 0) {
      return c.json({
        status: "error",
        message: "No database tables found",
        details: "Run migrations: /database/migrations/001_create_all_tables.sql and 002_seed_jobs.sql",
        connected: true,
        tablesFound: 0,
        tablesExpected: expectedTables
      });
    }
    
    if (tableCount < expectedTables) {
      return c.json({
        status: "warning",
        message: "Some database tables are missing",
        details: `Found ${tableCount} tables but expected ${expectedTables}`,
        connected: true,
        tablesFound: tableCount,
        tablesExpected: expectedTables
      });
    }

    // Check if jobs table has data
    const jobsResult = await db.query('SELECT COUNT(*) as job_count FROM jobs');
    const jobCount = parseInt(jobsResult.rows[0]?.job_count || '0');

    return c.json({
      status: "ok",
      message: "Database is properly configured",
      connected: true,
      tablesFound: tableCount,
      tablesExpected: expectedTables,
      jobsCount: jobCount,
      details: jobCount === 0 ? "Tables exist but no jobs found. Run 002_seed_jobs.sql" : "All good!"
    });
  } catch (error) {
    return c.json({
      status: "error",
      message: "Database diagnostic failed",
      details: error instanceof Error ? error.message : 'Unknown error',
      connected: false
    });
  }
});

// Initialize articles and help articles on server start
articles.initializeArticles().catch(console.error);
helpArticles.initializeHelpArticles().catch(console.error);
press.initializePress().catch(console.error);

// Article endpoints
app.get("/make-server-0d065801/articles", async (c) => {
  try {
    const allArticles = await articles.getAllArticles();
    return c.json({ articles: allArticles });
  } catch (error) {
    console.error('Error fetching articles:', error);
    return c.json({ error: 'Failed to fetch articles' }, 500);
  }
});

app.get("/make-server-0d065801/articles/:id", async (c) => {
  try {
    const id = c.req.param('id');
    const article = await articles.getArticleById(id);
    
    if (!article) {
      return c.json({ error: 'Article not found' }, 404);
    }
    
    return c.json({ article });
  } catch (error) {
    console.error('Error fetching article:', error);
    return c.json({ error: 'Failed to fetch article' }, 500);
  }
});

app.get("/make-server-0d065801/articles/category/:category", async (c) => {
  try {
    const category = c.req.param('category');
    const categoryArticles = await articles.getArticlesByCategory(category);
    return c.json({ articles: categoryArticles });
  } catch (error) {
    console.error('Error fetching articles by category:', error);
    return c.json({ error: 'Failed to fetch articles' }, 500);
  }
});

app.get("/make-server-0d065801/articles/featured", async (c) => {
  try {
    const featured = await articles.getFeaturedArticles();
    return c.json({ articles: featured });
  } catch (error) {
    console.error('Error fetching featured articles:', error);
    return c.json({ error: 'Failed to fetch featured articles' }, 500);
  }
});

// Reset articles endpoint - forces reinitialization with new images
app.post("/make-server-0d065801/articles/reset", async (c) => {
  try {
    await articles.resetArticles();
    return c.json({ success: true, message: 'Articles reset successfully' });
  } catch (error) {
    console.error('Error resetting articles:', error);
    return c.json({ error: 'Failed to reset articles' }, 500);
  }
});

// Article interactions endpoints
app.post("/make-server-0d065801/articles/:id/like", async (c) => {
  try {
    const id = c.req.param('id');
    const likes = await articles.likeArticle(id);
    return c.json({ success: true, likes });
  } catch (error) {
    console.error('Error liking article:', error);
    return c.json({ error: 'Failed to like article' }, 500);
  }
});

app.post("/make-server-0d065801/articles/:id/rating", async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json();
    const { rating } = body;
    
    if (!rating || rating < 1 || rating > 5) {
      return c.json({ error: 'Invalid rating. Must be between 1 and 5' }, 400);
    }
    
    const result = await articles.rateArticle(id, rating);
    return c.json({ success: true, ...result });
  } catch (error) {
    console.error('Error rating article:', error);
    return c.json({ error: 'Failed to rate article' }, 500);
  }
});

app.post("/make-server-0d065801/articles/:id/comments", async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json();
    const { authorName, content } = body;
    
    if (!authorName || !content) {
      return c.json({ error: 'Author name and content are required' }, 400);
    }
    
    const comment = await articles.addComment(id, authorName, content);
    return c.json({ success: true, comment });
  } catch (error) {
    console.error('Error adding comment:', error);
    return c.json({ error: 'Failed to add comment' }, 500);
  }
});

app.get("/make-server-0d065801/articles/:id/comments", async (c) => {
  try {
    const id = c.req.param('id');
    const comments = await articles.getComments(id);
    return c.json({ comments });
  } catch (error) {
    console.error('Error fetching comments:', error);
    return c.json({ error: 'Failed to fetch comments' }, 500);
  }
});

// Help Article endpoints - specific routes MUST come before parameterized routes
app.get("/make-server-0d065801/help-articles/popular", async (c) => {
  try {
    console.log('Fetching popular help articles...');
    const popular = await helpArticles.getPopularHelpArticles();
    console.log('Popular help articles fetched:', popular.length);
    return c.json({ articles: popular });
  } catch (error) {
    console.error('Error fetching popular help articles:', error);
    return c.json({ error: `Failed to fetch popular help articles: ${error.message}` }, 500);
  }
});

app.get("/make-server-0d065801/help-articles/category/:category", async (c) => {
  try {
    const category = c.req.param('category');
    console.log('Fetching help articles for category:', category);
    const categoryArticles = await helpArticles.getHelpArticlesByCategory(category);
    return c.json({ articles: categoryArticles });
  } catch (error) {
    console.error('Error fetching help articles by category:', error);
    return c.json({ error: `Failed to fetch help articles: ${error.message}` }, 500);
  }
});

app.get("/make-server-0d065801/help-articles", async (c) => {
  try {
    console.log('Fetching all help articles...');
    const allArticles = await helpArticles.getAllHelpArticles();
    console.log('All help articles fetched:', allArticles.length);
    return c.json({ articles: allArticles });
  } catch (error) {
    console.error('Error fetching help articles:', error);
    return c.json({ error: `Failed to fetch help articles: ${error.message}` }, 500);
  }
});

app.get("/make-server-0d065801/help-articles/:id", async (c) => {
  try {
    const id = c.req.param('id');
    console.log('Fetching help article by ID:', id);
    const article = await helpArticles.getHelpArticleById(id);
    
    if (!article) {
      console.log('Help article not found:', id);
      return c.json({ error: 'Help article not found' }, 404);
    }
    
    console.log('Help article found:', article.title);
    // Increment views
    await helpArticles.incrementViews(id);
    
    return c.json({ article });
  } catch (error) {
    console.error('Error fetching help article:', error, error.stack);
    return c.json({ error: `Failed to fetch help article: ${error.message}` }, 500);
  }
});

app.post("/make-server-0d065801/help-articles/:id/helpful", async (c) => {
  try {
    const id = c.req.param('id');
    console.log('Marking help article as helpful:', id);
    await helpArticles.markHelpful(id);
    const article = await helpArticles.getHelpArticleById(id);
    return c.json({ success: true, helpful: article?.helpful || 0 });
  } catch (error) {
    console.error('Error marking help article as helpful:', error);
    return c.json({ error: `Failed to mark as helpful: ${error.message}` }, 500);
  }
});

// Reset help articles (for development - re-initialize with new data)
app.post("/make-server-0d065801/help-articles/reset", async (c) => {
  try {
    console.log('Resetting help articles...');
    await kv.del('help_articles_initialized');
    await helpArticles.initializeHelpArticles();
    return c.json({ success: true, message: 'Help articles reset successfully' });
  } catch (error) {
    console.error('Error resetting help articles:', error);
    return c.json({ error: `Failed to reset help articles: ${error.message}` }, 500);
  }
});

// Helper function to get authenticated user ID
async function getAuthenticatedUserId(c: any): Promise<string | null> {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  
  const token = authHeader.substring(7);
  
  // For demo purposes without full auth, use the token as userId
  // In production, you'd validate the token with Supabase
  // For now, we'll use a demo user ID if no token or use token as ID
  if (!token || token === Deno.env.get('SUPABASE_ANON_KEY')) {
    return 'demo-user'; // Default demo user
  }
  
  // Try to validate with Supabase
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!
    );
    
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      return 'demo-user';
    }
    return user.id;
  } catch {
    return 'demo-user';
  }
}

// List Management Endpoints

// Get all lists for the authenticated user
app.get("/make-server-0d065801/lists", async (c) => {
  try {
    // Check if database is configured
    const dbUrl = Deno.env.get('DATABASE_URL') || Deno.env.get('SUPABASE_DB_URL');
    if (!dbUrl) {
      console.error('❌ DATABASE_URL is not set for lists endpoint');
      return c.json({ 
        success: false,
        lists: [], // Return empty array for graceful degradation
        error: 'Database not configured',
        details: 'DATABASE_URL environment variable is not set. Lists feature requires database setup.'
      }, 200); // Return 200 to avoid frontend errors
    }

    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const userLists = await lists.getUserLists(userId);
    
    // Initialize default wishlist if user has no lists
    if (userLists.length === 0) {
      const defaultList = await lists.initializeDefaultWishlist(userId);
      return c.json({ lists: [defaultList] });
    }
    
    return c.json({ lists: userLists });
  } catch (error) {
    console.error('Error fetching user lists:', error);
    // Check if it's a database table error
    if (error.message && error.message.includes('does not exist')) {
      return c.json({ 
        success: false,
        lists: [], // Return empty array for graceful degradation
        error: 'Database tables not created',
        details: 'Please run database migrations to create the shopping_lists table.'
      }, 200); // Return 200 to avoid frontend errors
    }
    return c.json({ error: `Failed to fetch lists: ${error.message}` }, 500);
  }
});

// Get a specific list
app.get("/make-server-0d065801/lists/:id", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const listId = c.req.param('id');
    const list = await lists.getListById(userId, listId);
    
    if (!list) {
      return c.json({ error: 'List not found' }, 404);
    }
    
    return c.json({ list });
  } catch (error) {
    console.error('Error fetching list:', error);
    return c.json({ error: `Failed to fetch list: ${error.message}` }, 500);
  }
});

// Create a new list
app.post("/make-server-0d065801/lists", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const { name, description } = body;
    
    if (!name) {
      return c.json({ error: 'List name is required' }, 400);
    }
    
    const newList = await lists.createList(userId, name, description);
    return c.json({ success: true, list: newList });
  } catch (error) {
    console.error('Error creating list:', error);
    return c.json({ error: `Failed to create list: ${error.message}` }, 500);
  }
});

// Update a list
app.put("/make-server-0d065801/lists/:id", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const listId = c.req.param('id');
    const body = await c.req.json();
    const { name, description } = body;
    
    const updatedList = await lists.updateList(userId, listId, { name, description });
    
    if (!updatedList) {
      return c.json({ error: 'List not found' }, 404);
    }
    
    return c.json({ success: true, list: updatedList });
  } catch (error) {
    console.error('Error updating list:', error);
    return c.json({ error: `Failed to update list: ${error.message}` }, 500);
  }
});

// Delete a list
app.delete("/make-server-0d065801/lists/:id", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const listId = c.req.param('id');
    const deleted = await lists.deleteList(userId, listId);
    
    if (!deleted) {
      return c.json({ error: 'List not found' }, 404);
    }
    
    return c.json({ success: true });
  } catch (error) {
    console.error('Error deleting list:', error);
    return c.json({ error: `Failed to delete list: ${error.message}` }, 500);
  }
});

// Add product to a list
app.post("/make-server-0d065801/lists/:id/products", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const listId = c.req.param('id');
    const body = await c.req.json();
    const { product } = body;
    
    if (!product || !product.id || !product.name) {
      return c.json({ error: 'Invalid product data' }, 400);
    }
    
    const updatedList = await lists.addProductToList(userId, listId, product);
    
    if (!updatedList) {
      return c.json({ error: 'List not found' }, 404);
    }
    
    return c.json({ success: true, list: updatedList });
  } catch (error) {
    console.error('Error adding product to list:', error);
    return c.json({ error: `Failed to add product: ${error.message}` }, 500);
  }
});

// Remove product from a list
app.delete("/make-server-0d065801/lists/:id/products/:productId", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const listId = c.req.param('id');
    const productId = c.req.param('productId');
    
    const updatedList = await lists.removeProductFromList(userId, listId, productId);
    
    if (!updatedList) {
      return c.json({ error: 'List not found' }, 404);
    }
    
    return c.json({ success: true, list: updatedList });
  } catch (error) {
    console.error('Error removing product from list:', error);
    return c.json({ error: `Failed to remove product: ${error.message}` }, 500);
  }
});

// Get lists stats
app.get("/make-server-0d065801/lists/stats", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const stats = await lists.getListsStats(userId);
    return c.json({ stats });
  } catch (error) {
    console.error('Error fetching lists stats:', error);
    return c.json({ error: `Failed to fetch stats: ${error.message}` }, 500);
  }
});

// Review Management Endpoints

// Get all reviews for an entity (product, article, etc.)
app.get("/make-server-0d065801/reviews/:entityType/:entityId", async (c) => {
  try {
    const entityType = c.req.param('entityType');
    const entityId = c.req.param('entityId');
    const reviewsList = await reviews.getReviews(entityId, entityType);
    const stats = await reviews.getReviewStats(entityId, entityType);
    return c.json({ reviews: reviewsList, stats });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    return c.json({ error: `Failed to fetch reviews: ${error.message}` }, 500);
  }
});

// Add a new review
app.post("/make-server-0d065801/reviews/:entityType/:entityId", async (c) => {
  try {
    const entityType = c.req.param('entityType');
    const entityId = c.req.param('entityId');
    const body = await c.req.json();
    const { rating, title, comment, verified, images } = body;
    
    if (!rating || rating < 1 || rating > 5) {
      return c.json({ error: 'Invalid rating. Must be between 1 and 5' }, 400);
    }
    
    if (!title || !comment) {
      return c.json({ error: 'Title and comment are required' }, 400);
    }
    
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    // Mock user name - in production, fetch from user profile
    const userName = 'Demo User';
    
    const newReview = await reviews.addReview(
      entityId,
      entityType,
      userId,
      userName,
      rating,
      title,
      comment,
      verified || false,
      undefined, // userAvatar
      images
    );
    
    return c.json({ success: true, review: newReview });
  } catch (error) {
    console.error('Error adding review:', error);
    return c.json({ error: `Failed to add review: ${error.message}` }, 500);
  }
});

// Update a review
app.put("/make-server-0d065801/reviews/:entityType/:entityId/:reviewId", async (c) => {
  try {
    const entityType = c.req.param('entityType');
    const entityId = c.req.param('entityId');
    const reviewId = c.req.param('reviewId');
    const body = await c.req.json();
    const { rating, title, comment, images } = body;
    
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const updatedReview = await reviews.updateReview(
      entityId,
      entityType,
      reviewId,
      userId,
      { rating, title, comment, images }
    );
    
    if (!updatedReview) {
      return c.json({ error: 'Review not found' }, 404);
    }
    
    return c.json({ success: true, review: updatedReview });
  } catch (error) {
    console.error('Error updating review:', error);
    return c.json({ error: `Failed to update review: ${error.message}` }, 500);
  }
});

// Delete a review
app.delete("/make-server-0d065801/reviews/:entityType/:entityId/:reviewId", async (c) => {
  try {
    const entityType = c.req.param('entityType');
    const entityId = c.req.param('entityId');
    const reviewId = c.req.param('reviewId');
    
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const deleted = await reviews.deleteReview(entityId, entityType, reviewId, userId);
    
    if (!deleted) {
      return c.json({ error: 'Review not found' }, 404);
    }
    
    return c.json({ success: true });
  } catch (error) {
    console.error('Error deleting review:', error);
    return c.json({ error: `Failed to delete review: ${error.message}` }, 500);
  }
});

// Mark review as helpful
app.post("/make-server-0d065801/reviews/:entityType/:entityId/:reviewId/helpful", async (c) => {
  try {
    const entityType = c.req.param('entityType');
    const entityId = c.req.param('entityId');
    const reviewId = c.req.param('reviewId');
    
    const userId = await getAuthenticatedUserId(c);
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const review = await reviews.markReviewHelpful(entityId, entityType, reviewId, userId);
    
    if (!review) {
      return c.json({ error: 'Review not found' }, 404);
    }
    
    return c.json({ success: true, review });
  } catch (error) {
    console.error('Error marking review as helpful:', error);
    return c.json({ error: `Failed to mark review as helpful: ${error.message}` }, 500);
  }
});

// Get most helpful reviews
app.get("/make-server-0d065801/reviews/:entityType/:entityId/helpful", async (c) => {
  try {
    const entityType = c.req.param('entityType');
    const entityId = c.req.param('entityId');
    const limit = parseInt(c.req.query('limit') || '3');
    
    const helpfulReviews = await reviews.getMostHelpfulReviews(entityId, entityType, limit);
    return c.json({ reviews: helpfulReviews });
  } catch (error) {
    console.error('Error fetching helpful reviews:', error);
    return c.json({ error: `Failed to fetch helpful reviews: ${error.message}` }, 500);
  }
});

// Jobs Management Endpoints - Mount the jobs routes
app.route("/make-server-0d065801/jobs", jobsApp);
// Note: /hr/jobs route is handled by hrApp (for HR admin features)
// Public job listings use /jobs endpoint above

// Press Management Endpoints

// Get all press articles
app.get("/make-server-0d065801/press/articles", async (c) => {
  try {
    const articles = await press.getAllPressArticles();
    console.log(`Fetched ${articles.length} press articles`);
    return c.json({ articles });
  } catch (error) {
    console.error('Error fetching press articles:', error);
    return c.json({ error: `Failed to fetch press articles: ${error.message}` }, 500);
  }
});

// Get featured press articles
app.get("/make-server-0d065801/press/articles/featured", async (c) => {
  try {
    const articles = await press.getFeaturedPressArticles();
    return c.json({ articles });
  } catch (error) {
    console.error('Error fetching featured press articles:', error);
    return c.json({ error: `Failed to fetch featured press articles: ${error.message}` }, 500);
  }
});

// Get press articles by category
app.get("/make-server-0d065801/press/articles/category/:category", async (c) => {
  try {
    const category = c.req.param('category');
    const articles = await press.getPressArticlesByCategory(category);
    return c.json({ articles });
  } catch (error) {
    console.error('Error fetching press articles by category:', error);
    return c.json({ error: `Failed to fetch press articles: ${error.message}` }, 500);
  }
});

// Create press article (protected)
app.post("/make-server-0d065801/press/articles", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const article = await press.createPressArticle(body);
    return c.json({ success: true, article });
  } catch (error) {
    console.error('Error creating press article:', error);
    return c.json({ error: `Failed to create press article: ${error.message}` }, 500);
  }
});

// Update press article (protected)
app.put("/make-server-0d065801/press/articles/:id", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const id = c.req.param('id');
    const body = await c.req.json();
    const article = await press.updatePressArticle(id, body);
    
    if (!article) {
      return c.json({ error: 'Press article not found' }, 404);
    }
    
    return c.json({ success: true, article });
  } catch (error) {
    console.error('Error updating press article:', error);
    return c.json({ error: `Failed to update press article: ${error.message}` }, 500);
  }
});

// Delete press article (protected)
app.delete("/make-server-0d065801/press/articles/:id", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const id = c.req.param('id');
    const deleted = await press.deletePressArticle(id);
    
    if (!deleted) {
      return c.json({ error: 'Press article not found' }, 404);
    }
    
    return c.json({ success: true });
  } catch (error) {
    console.error('Error deleting press article:', error);
    return c.json({ error: `Failed to delete press article: ${error.message}` }, 500);
  }
});

// Reset press articles to default (protected)
app.post("/make-server-0d065801/press/articles/reset", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    await press.resetPressArticles();
    return c.json({ success: true, message: 'Press articles reset successfully' });
  } catch (error) {
    console.error('Error resetting press articles:', error);
    return c.json({ error: `Failed to reset press articles: ${error.message}` }, 500);
  }
});

// Get all press releases
app.get("/make-server-0d065801/press/releases", async (c) => {
  try {
    const releases = await press.getAllPressReleases();
    return c.json({ releases });
  } catch (error) {
    console.error('Error fetching press releases:', error);
    return c.json({ error: `Failed to fetch press releases: ${error.message}` }, 500);
  }
});

// Get press release by slug
app.get("/make-server-0d065801/press/releases/:slug", async (c) => {
  try {
    const slug = c.req.param('slug');
    const release = await press.getPressReleaseBySlug(slug);
    
    if (!release) {
      return c.json({ error: 'Press release not found' }, 404);
    }
    
    return c.json({ release });
  } catch (error) {
    console.error('Error fetching press release:', error);
    return c.json({ error: `Failed to fetch press release: ${error.message}` }, 500);
  }
});

// Create press release (protected)
app.post("/make-server-0d065801/press/releases", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const release = await press.createPressRelease(body);
    return c.json({ success: true, release });
  } catch (error) {
    console.error('Error creating press release:', error);
    return c.json({ error: `Failed to create press release: ${error.message}` }, 500);
  }
});

// Update press release (protected)
app.put("/make-server-0d065801/press/releases/:id", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const id = c.req.param('id');
    const body = await c.req.json();
    const release = await press.updatePressRelease(id, body);
    
    if (!release) {
      return c.json({ error: 'Press release not found' }, 404);
    }
    
    return c.json({ success: true, release });
  } catch (error) {
    console.error('Error updating press release:', error);
    return c.json({ error: `Failed to update press release: ${error.message}` }, 500);
  }
});

// Delete press release (protected)
app.delete("/make-server-0d065801/press/releases/:id", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const id = c.req.param('id');
    const deleted = await press.deletePressRelease(id);
    
    if (!deleted) {
      return c.json({ error: 'Press release not found' }, 404);
    }
    
    return c.json({ success: true });
  } catch (error) {
    console.error('Error deleting press release:', error);
    return c.json({ error: `Failed to delete press release: ${error.message}` }, 500);
  }
});

// Get media kit
app.get("/make-server-0d065801/press/media-kit", async (c) => {
  try {
    const assets = await press.getMediaKit();
    return c.json({ assets });
  } catch (error) {
    console.error('Error fetching media kit:', error);
    return c.json({ error: `Failed to fetch media kit: ${error.message}` }, 500);
  }
});

// Add media kit asset (protected)
app.post("/make-server-0d065801/press/media-kit", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const asset = await press.addMediaKitAsset(body);
    return c.json({ success: true, asset });
  } catch (error) {
    console.error('Error adding media kit asset:', error);
    return c.json({ error: `Failed to add media kit asset: ${error.message}` }, 500);
  }
});

// Delete media kit asset (protected)
app.delete("/make-server-0d065801/press/media-kit/:id", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const id = c.req.param('id');
    const deleted = await press.deleteMediaKitAsset(id);
    
    if (!deleted) {
      return c.json({ error: 'Media kit asset not found' }, 404);
    }
    
    return c.json({ success: true });
  } catch (error) {
    console.error('Error deleting media kit asset:', error);
    return c.json({ error: `Failed to delete media kit asset: ${error.message}` }, 500);
  }
});

// Get company facts
app.get("/make-server-0d065801/press/company-facts", async (c) => {
  try {
    const facts = await press.getCompanyFacts();
    return c.json({ facts });
  } catch (error) {
    console.error('Error fetching company facts:', error);
    return c.json({ error: `Failed to fetch company facts: ${error.message}` }, 500);
  }
});

// Update company facts (protected)
app.put("/make-server-0d065801/press/company-facts", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const facts = await press.updateCompanyFacts(body);
    return c.json({ success: true, facts });
  } catch (error) {
    console.error('Error updating company facts:', error);
    return c.json({ error: `Failed to update company facts: ${error.message}` }, 500);
  }
});

// Press contact form submission
app.post("/make-server-0d065801/press/contact", async (c) => {
  try {
    const body = await c.req.json();
    
    // Validate required fields
    if (!body.name || !body.email || !body.organization || !body.subject || !body.message) {
      return c.json({ error: 'Missing required fields' }, 400);
    }
    
    // Create the submission
    const submission = await press.createPressContactSubmission({
      name: body.name,
      email: body.email,
      message: `Organization: ${body.organization}\nPhone: ${body.phone || 'Not provided'}\nSubject: ${body.subject}\n\nMessage:\n${body.message}`,
    });
    
    console.log(`Press contact submission created: ${submission.id} from ${body.email}`);
    
    return c.json({ success: true, submission });
  } catch (error) {
    console.error('Error creating press contact submission:', error);
    return c.json({ error: `Failed to submit contact form: ${error.message}` }, 500);
  }
});

// Get all press contact submissions (protected)
app.get("/make-server-0d065801/press/contact", async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    const accessToken = authHeader?.split(' ')[1] || null;
    const userId = await press.verifyAdmin(accessToken);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const submissions = await press.getAllPressContactSubmissions();
    return c.json({ submissions });
  } catch (error) {
    console.error('Error fetching press contact submissions:', error);
    return c.json({ error: `Failed to fetch contact submissions: ${error.message}` }, 500);
  }
});

// Job Application Draft Management Endpoints

// Get draft for a job
app.get("/make-server-0d065801/api/job-applications/draft", async (c) => {
  try {
    const jobId = parseInt(c.req.query('jobId') || '0');
    const email = c.req.query('email');
    
    if (!jobId || !email) {
      return c.json({ error: 'Job ID and email are required' }, 400);
    }
    
    const draft = await jobApplicationDrafts.getDraft(jobId, email);
    
    if (!draft) {
      return c.json(null);
    }
    
    return c.json(draft);
  } catch (error) {
    console.error('Error fetching draft:', error);
    return c.json({ error: `Failed to fetch draft: ${error.message}` }, 500);
  }
});

// Save or update draft
app.post("/make-server-0d065801/api/job-applications/draft", async (c) => {
  try {
    const body = await c.req.json();
    const { id, jobId, jobTitle, email, formData, currentStep } = body;
    
    if (!jobId || !email) {
      return c.json({ error: 'Job ID and email are required' }, 400);
    }
    
    const draft = await jobApplicationDrafts.saveDraft({
      id,
      jobId,
      jobTitle,
      email,
      formData,
      currentStep,
      updatedAt: new Date().toISOString(),
    });
    
    return c.json(draft);
  } catch (error) {
    console.error('Error saving draft:', error);
    return c.json({ error: `Failed to save draft: ${error.message}` }, 500);
  }
});

// Delete draft
app.delete("/make-server-0d065801/api/job-applications/draft/:id", async (c) => {
  try {
    const id = c.req.param('id');
    const email = c.req.query('email');
    
    if (!email) {
      return c.json({ error: 'Email is required' }, 400);
    }
    
    const deleted = await jobApplicationDrafts.deleteDraft(id, email);
    
    if (!deleted) {
      return c.json({ error: 'Draft not found' }, 404);
    }
    
    return c.json({ success: true });
  } catch (error) {
    console.error('Error deleting draft:', error);
    return c.json({ error: `Failed to delete draft: ${error.message}` }, 500);
  }
});

// Get all drafts for a user
app.get("/make-server-0d065801/api/job-applications/drafts", async (c) => {
  try {
    const email = c.req.query('email');
    
    if (!email) {
      return c.json({ error: 'Email is required' }, 400);
    }
    
    const drafts = await jobApplicationDrafts.getUserDrafts(email);
    return c.json({ drafts });
  } catch (error) {
    console.error('Error fetching user drafts:', error);
    return c.json({ error: `Failed to fetch drafts: ${error.message}` }, 500);
  }
});

// ===== CANDIDATE PORTAL ENDPOINTS =====

// Submit job application (creates user + application)
app.post("/make-server-0d065801/recruitment/applications/submit", async (c) => {
  try {
    const body = await c.req.json();
    const { email, password, name, jobId, jobTitle, applicationData } = body;
    
    console.log('📥 Received application submission:', { 
      email, 
      name, 
      jobId, 
      jobId_type: typeof jobId,
      jobId_value: JSON.stringify(jobId),
      jobTitle, 
      hasPassword: !!password, 
      hasApplicationData: !!applicationData,
      applicationData_keys: applicationData ? Object.keys(applicationData) : [],
      applicationData_jobId: applicationData?.jobId,
      applicationData_jobId_type: typeof applicationData?.jobId
    });
    
    // Validate required fields (jobId can be 0 or any number, so check for null/undefined specifically)
    if (!email || !password || !name || jobId === null || jobId === undefined || !jobTitle) {
      console.error('❌ Missing required fields:', { 
        hasEmail: !!email, 
        hasPassword: !!password, 
        hasName: !!name, 
        jobId, 
        hasJobTitle: !!jobTitle 
      });
      return c.json({ error: 'Missing required fields' }, 400);
    }
    
    // Create candidate user and application
    const result = await recruitment.createCandidateUser(email, password, name, {
      jobId,
      jobTitle,
      ...applicationData
    });
    
    console.log('✅ Application submitted successfully:', result);
    
    return c.json({ success: true, ...result });
  } catch (error) {
    console.error('Error submitting application:', error);
    return c.json({ error: `Failed to submit application: ${error.message}` }, 500);
  }
});

// Submit job application for authenticated user
app.post("/make-server-0d065801/recruitment/applications", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized - Please create an account first' }, 401);
    }

    const body = await c.req.json();
    const { jobId, jobTitle, applicationData } = body;
    
    if (!jobId || !jobTitle || !applicationData) {
      return c.json({ error: 'Missing required fields: jobId, jobTitle, applicationData' }, 400);
    }
    
    // Store the application with user ID
    const applicationId = crypto.randomUUID();
    await kv.set(`application:${applicationId}`, {
      ...applicationData,
      userId,
      id: applicationId,
      status: 'submitted',
      statusType: 'submitted',
      department: 'Engineering',
      location: 'Luxembourg',
      type: 'Full-time',
      appliedDate: new Date().toISOString(),
      lastUpdate: new Date().toISOString(),
      timeline: [
        { 
          stage: "Application Submitted", 
          date: new Date().toISOString(), 
          completed: true 
        },
        { stage: "Resume Screening", date: null, completed: false, upcoming: true },
        { stage: "Interview", date: null, completed: false },
        { stage: "Final Decision", date: null, completed: false }
      ]
    });

    // Add to user's applications list
    const existingApplications = await kv.get(`user:${userId}:applications`) || [];
    await kv.set(`user:${userId}:applications`, [...existingApplications, applicationId]);

    // Update user profile application count
    const userProfile = await kv.get(`user:${userId}:profile`);
    if (userProfile) {
      userProfile.profiles.candidate.applicationCount = (userProfile.profiles.candidate.applicationCount || 0) + 1;
      await kv.set(`user:${userId}:profile`, userProfile);
    }

    // Initialize a welcome message thread
    const threadId = crypto.randomUUID();
    await kv.set(`message:thread:user:${userId}:${threadId}`, {
      id: threadId,
      userId,
      applicationId,
      name: 'HR Team',
      avatar: 'H',
      position: jobTitle,
      lastMessage: `Thank you for applying to the ${jobTitle} position! We'll review your application and get back to you soon.`,
      timestamp: 'Just now',
      lastMessageTime: new Date().toISOString(),
      unread: true,
      starred: false,
      messages: [
        {
          id: crypto.randomUUID(),
          sender: 'HR Team',
          senderAvatar: 'H',
          message: `Thank you for applying to the ${jobTitle} position! We'll review your application and get back to you soon.`,
          timestamp: new Date().toISOString(),
          isRecruiter: true
        }
      ]
    });

    // Initialize sample document (CV from application) if provided
    if (applicationData.cv) {
      const docId = crypto.randomUUID();
      await kv.set(`document:user:${userId}:${docId}`, {
        id: docId,
        userId,
        name: applicationData.cvFileName || 'Resume.pdf',
        type: 'Resume',
        size: '245 KB',
        uploadedDate: new Date().toISOString(),
        status: 'active',
        applications: [jobTitle]
      });
    }

    return c.json({ success: true, applicationId });
  } catch (error) {
    console.error('Error submitting application:', error);
    return c.json({ error: `Failed to submit application: ${error.message}` }, 500);
  }
});

// Get user applications
app.get("/make-server-0d065801/recruitment/applications", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    console.log(`📋 Fetching applications for user: ${userId}`);
    
    // Wrap in try-catch to ensure we ALWAYS return something
    let applications = [];
    try {
      applications = await recruitment.getUserApplications(userId);
      console.log(`✅ Successfully fetched ${applications.length} applications for user: ${userId}`);
    } catch (innerError) {
      console.error('❌ Error in getUserApplications, returning empty array:', innerError.message);
      // Return empty array instead of throwing
      applications = [];
    }
    
    return c.json({ applications });
  } catch (error) {
    console.error('❌ Error fetching applications:', error);
    console.error('Error message:', error.message);
    console.error('Error stack:', error.stack);
    // Return empty array instead of error to prevent frontend crash
    return c.json({ applications: [] });
  }
});

// Get user interviews
app.get("/make-server-0d065801/recruitment/interviews", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    let interviews = [];
    try {
      interviews = await recruitment.getUserInterviews(userId);
      console.log(`✅ Successfully fetched ${interviews.length} interviews for user: ${userId}`);
    } catch (innerError) {
      console.error('❌ Error in getUserInterviews, returning empty array:', innerError.message);
      interviews = [];
    }
    
    return c.json({ interviews });
  } catch (error) {
    console.error('Error fetching interviews:', error);
    return c.json({ interviews: [] });
  }
});

// Get user documents
app.get("/make-server-0d065801/recruitment/documents", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const documents = await recruitment.getUserDocuments(userId);
    return c.json({ documents });
  } catch (error) {
    console.error('Error fetching documents:', error);
    return c.json({ error: `Failed to fetch documents: ${error.message}` }, 500);
  }
});

// Upload document
app.post("/make-server-0d065801/recruitment/documents", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const result = await recruitment.uploadDocument(userId, body);
    return c.json(result);
  } catch (error) {
    console.error('Error uploading document:', error);
    return c.json({ error: `Failed to upload document: ${error.message}` }, 500);
  }
});

// Delete document
app.delete("/make-server-0d065801/recruitment/documents/:id", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const documentId = c.req.param('id');
    const result = await recruitment.deleteDocument(userId, documentId);
    return c.json(result);
  } catch (error) {
    console.error('Error deleting document:', error);
    return c.json({ error: `Failed to delete document: ${error.message}` }, 500);
  }
});

// Get user messages
app.get("/make-server-0d065801/recruitment/messages", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    console.log(`💬 Fetching messages for user: ${userId}`);
    
    let messages = [];
    try {
      messages = await recruitment.getUserMessages(userId);
      console.log(`✅ Successfully fetched ${messages.length} message threads for user: ${userId}`);
    } catch (innerError) {
      console.error('❌ Error in getUserMessages, returning empty array:', innerError.message);
      messages = [];
    }
    
    return c.json({ messages });
  } catch (error) {
    console.error('❌ Error fetching messages:', error);
    console.error('Error message:', error.message);
    console.error('Error stack:', error.stack);
    return c.json({ messages: [] });
  }
});

// Get message thread
app.get("/make-server-0d065801/recruitment/messages/:threadId", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const threadId = c.req.param('threadId');
    const thread = await recruitment.getMessageThread(userId, threadId);
    
    if (!thread) {
      return c.json({ error: 'Thread not found' }, 404);
    }
    
    return c.json({ thread });
  } catch (error) {
    console.error('Error fetching message thread:', error);
    return c.json({ error: `Failed to fetch message thread: ${error.message}` }, 500);
  }
});

// ===== DEBUG ENDPOINTS (for troubleshooting auth issues) =====

// Check if user exists
app.post("/make-server-0d065801/debug/check-user", async (c) => {
  try {
    const body = await c.req.json();
    const { email } = body;
    
    if (!email) {
      return c.json({ error: 'Email required' }, 400);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // List all users and find by email
    const { data: { users }, error } = await supabase.auth.admin.listUsers();
    
    if (error) {
      console.error('Error listing users:', error);
      return c.json({ error: error.message }, 500);
    }

    const user = users?.find(u => u.email === email);
    
    if (user) {
      return c.json({
        exists: true,
        id: user.id,
        email: user.email,
        created_at: user.created_at,
        email_confirmed_at: user.email_confirmed_at,
        user_metadata: user.user_metadata,
        roles: user.user_metadata?.roles || []
      });
    } else {
      return c.json({ exists: false, message: 'User not found' });
    }
  } catch (error) {
    console.error('Error checking user:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Reset user password
app.post("/make-server-0d065801/debug/reset-password", async (c) => {
  try {
    const body = await c.req.json();
    const { email, newPassword } = body;
    
    if (!email || !newPassword) {
      return c.json({ error: 'Email and newPassword required' }, 400);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Find user by email
    const { data: { users } } = await supabase.auth.admin.listUsers();
    const user = users?.find(u => u.email === email);
    
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }

    // Update password
    const { error } = await supabase.auth.admin.updateUserById(user.id, {
      password: newPassword
    });

    if (error) {
      console.error('Error resetting password:', error);
      return c.json({ error: error.message }, 500);
    }

    return c.json({ success: true, message: 'Password reset successfully' });
  } catch (error) {
    console.error('Error resetting password:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Send message
app.post("/make-server-0d065801/recruitment/messages/:threadId", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const threadId = c.req.param('threadId');
    const body = await c.req.json();
    const { message } = body;
    
    if (!message) {
      return c.json({ error: 'Message is required' }, 400);
    }
    
    const result = await recruitment.sendMessage(userId, threadId, message);
    return c.json(result);
  } catch (error) {
    console.error('Error sending message:', error);
    return c.json({ error: `Failed to send message: ${error.message}` }, 500);
  }
});

// Get user stats
app.get("/make-server-0d065801/recruitment/stats", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    let stats = {
      applicationCount: 0,
      interviewCount: 0,
      unreadMessageCount: 0,
      activeApplications: 0
    };
    
    try {
      stats = await recruitment.getUserStats(userId);
      console.log(`✅ Successfully fetched stats for user: ${userId}`);
    } catch (innerError) {
      console.error('❌ Error in getUserStats, returning empty stats:', innerError.message);
    }
    
    return c.json({ stats });
  } catch (error) {
    console.error('Error fetching stats:', error);
    return c.json({ 
      stats: {
        applicationCount: 0,
        interviewCount: 0,
        unreadMessageCount: 0,
        activeApplications: 0
      }
    });
  }
});

// Candidate self-schedule interview
app.post("/make-server-0d065801/recruitment/interviews/book", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const { applicationId, slot } = body;
    
    if (!applicationId || !slot) {
      return c.json({ error: 'Application ID and slot are required' }, 400);
    }
    
    const result = await recruitment.bookInterview(userId, applicationId, slot);
    return c.json(result);
  } catch (error) {
    console.error('Error booking interview:', error);
    return c.json({ error: `Failed to book interview: ${error.message}` }, 500);
  }
});

// Get available slots for candidate's application
app.get("/make-server-0d065801/recruitment/applications/:id/available-slots", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const applicationId = c.req.param('id');
    const result = await recruitment.getAvailableSlotsForApplication(userId, applicationId);
    return c.json(result);
  } catch (error) {
    console.error('Error fetching available slots:', error);
    return c.json({ error: `Failed to fetch available slots: ${error.message}` }, 500);
  }
});

// Create HR user (for admin/development purposes)
app.post("/make-server-0d065801/create-hr-user", async (c) => {
  try {
    const body = await c.req.json();
    const { email, password, name } = body;
    
    if (!email || !password || !name) {
      return c.json({ error: 'Email, password, and name are required' }, 400);
    }

    // Create user with Supabase Auth
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm since we don't have email configured
      user_metadata: {
        name,
        roles: ['hr']
      }
    });

    if (authError) {
      console.error('Error creating HR user:', authError);
      return c.json({ error: `Failed to create user: ${authError.message}` }, 400);
    }

    console.log('HR user created successfully:', email);
    
    return c.json({ 
      success: true, 
      userId: authData.user.id,
      email,
      message: 'HR user created successfully. You can now login.'
    });
  } catch (error) {
    console.error('Error in create-hr-user:', error);
    return c.json({ error: `Failed to create HR user: ${error.message}` }, 500);
  }
});

// ===== HR PORTAL ENDPOINTS =====
app.route("/make-server-0d065801/hr", hrApp);

// ===== PROVIDER SEARCH ENDPOINTS =====

// Search for healthcare providers
app.post("/make-server-0d065801/providers/search", async (c) => {
  try {
    const body = await c.req.json();
    const searchParams = body;
    
    const results = await providers.searchProviders(searchParams);
    return c.json({ success: true, providers: results, count: results.length });
  } catch (error) {
    console.error('Error searching providers:', error);
    return c.json({ error: `Failed to search providers: ${error.message}` }, 500);
  }
});

// Search for healthcare providers (GET version for URL params)
app.get("/make-server-0d065801/providers/search", async (c) => {
  try {
    const type = c.req.query('type') as "doctor" | "pharmacy";
    const country = c.req.query('country') || '';
    const query = c.req.query('q') || '';
    const location = c.req.query('location') || '';
    const lat = c.req.query('lat') ? parseFloat(c.req.query('lat')!) : undefined;
    const lon = c.req.query('lon') ? parseFloat(c.req.query('lon')!) : undefined;
    const radius = c.req.query('radius') ? parseInt(c.req.query('radius')!) : 10;
    const openSaturday = c.req.query('openSaturday') === 'true';
    const onDuty = c.req.query('onDuty') === 'true';
    
    console.log('🔍 Search endpoint called with params:', {
      type, country, query, location, lat, lon, radius, openSaturday, onDuty
    });
    
    const searchParams = {
      type,
      location,
      name: query,
      radius,
      openSaturday,
      isOnDuty: onDuty,
      lat,
      lon,
    };
    
    const results = await providers.searchProviders(searchParams);
    console.log('✅ Search completed:', results.length, 'results found');
    
    return c.json({ success: true, results, count: results.length });
  } catch (error) {
    console.error('❌ Error searching providers:', error);
    return c.json({ error: `Failed to search providers: ${error.message}` }, 500);
  }
});

// Location suggestions endpoint
app.get('/make-server-0d065801/providers/locations', async (c) => {
  try {
    const query = c.req.query('q');
    const country = c.req.query('country');
    
    if (!query) {
      return c.json({ error: 'Query parameter required' }, 400);
    }
    
    console.log('📍 Location suggestions endpoint called');
    console.log('📍 Query:', query, 'Country:', country);
    
    const suggestions = await providers.getLocationSuggestions(query, country);
    
    console.log('📍 Returning', suggestions.length, 'location suggestions');
    
    return c.json({ suggestions });
  } catch (error: any) {
    console.error('Error in locations endpoint:', error);
    return c.json({ error: error.message, suggestions: [] }, 500);
  }
});

// TEST ENDPOINT - Direct Nominatim test
app.get('/make-server-0d065801/test/nominatim', async (c) => {
  try {
    const query = c.req.query('q') || 'L';
    const country = c.req.query('country') || 'LU';
    
    console.log('🧪 TEST: Calling Nominatim directly');
    console.log('🧪 Query:', query, 'Country:', country);
    
    const params = new URLSearchParams({
      q: query,
      format: 'json',
      addressdetails: '1',
      limit: '50',
      'accept-language': 'en',
      countrycodes: country.toLowerCase(),
    });
    
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?${params}`;
    console.log('🧪 URL:', nominatimUrl);
    
    const response = await fetch(nominatimUrl, {
      headers: {
        'User-Agent': 'Mediloop/1.0 (healthcare-app)',
      }
    });
    
    const data = await response.json();
    
    console.log('🧪 Got', data.length, 'results from Nominatim');
    
    return c.json({
      query,
      country,
      url: nominatimUrl,
      totalResults: data.length,
      results: data
    });
  } catch (error: any) {
    console.error('🧪 TEST ERROR:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get provider autocomplete suggestions
app.get("/make-server-0d065801/providers/suggestions", async (c) => {
  try {
    const type = c.req.query('type') as "doctor" | "pharmacy";
    const location = c.req.query('location') || '';
    const country = c.req.query('country') || '';
    const query = c.req.query('q') || '';
    const lat = c.req.query('lat') ? parseFloat(c.req.query('lat')!) : undefined;
    const lon = c.req.query('lon') ? parseFloat(c.req.query('lon')!) : undefined;
    
    console.log('🔍 Provider suggestions API called - Type:', type, 'Location:', location || 'NONE', 'Country:', country, 'Query:', query);
    
    if (!type || query.length < 1) {
      console.log('⚠️ Missing type or query too short');
      return c.json({ suggestions: [] });
    }
    
    // If no location provided, geocode the country to get center coordinates
    let centerLat = lat;
    let centerLon = lon;
    let searchLocation = location;
    
    if (!location && country) {
      console.log('📍 No location provided, using country center:', country);
      // Use country name as location for geocoding
      searchLocation = country;
      // The backend will geocode this to get center coordinates
    }
    
    if (!searchLocation) {
      console.log('⚠️ No location or country provided');
      return c.json({ suggestions: [] });
    }
    
    const suggestions = await providers.getProviderSuggestions(type, searchLocation, query, centerLat, centerLon);
    console.log('✅ Provider suggestions found:', suggestions.length, 'items');
    
    return c.json({ suggestions, count: suggestions.length });
  } catch (error) {
    console.error('❌ Error getting provider suggestions:', error);
    return c.json({ error: `Failed to get provider suggestions: ${error.message}` }, 500);
  }
});

// Invite a provider to join Mediloop
app.post("/make-server-0d065801/providers/invite", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const { providerData, userName } = body;
    
    if (!providerData || !providerData.name || !providerData.email) {
      return c.json({ error: 'Provider name and email are required' }, 400);
    }
    
    const result = await providers.inviteProvider(userId, userName, providerData);
    return c.json(result);
  } catch (error) {
    console.error('Error inviting provider:', error);
    return c.json({ error: `Failed to invite provider: ${error.message}` }, 500);
  }
});

// Connect with a provider
app.post("/make-server-0d065801/providers/connect", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const { providerId, providerType } = body;
    
    if (!providerId || !providerType) {
      return c.json({ error: 'Provider ID and type are required' }, 400);
    }
    
    const result = await providers.connectWithProvider(userId, providerId, providerType);
    return c.json(result);
  } catch (error) {
    console.error('Error connecting with provider:', error);
    return c.json({ error: `Failed to connect with provider: ${error.message}` }, 500);
  }
});

// Set default pharmacy
app.post("/make-server-0d065801/providers/set-default-pharmacy", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const body = await c.req.json();
    const { pharmacyId, pharmacyData } = body;
    
    if (!pharmacyId || !pharmacyData) {
      return c.json({ error: 'Pharmacy ID and data are required' }, 400);
    }
    
    const result = await providers.setDefaultPharmacy(userId, pharmacyId, pharmacyData);
    return c.json(result);
  } catch (error) {
    console.error('Error setting default pharmacy:', error);
    return c.json({ error: `Failed to set default pharmacy: ${error.message}` }, 500);
  }
});

// Get user's default pharmacy
app.get("/make-server-0d065801/providers/default-pharmacy", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const pharmacy = await providers.getDefaultPharmacy(userId);
    return c.json({ pharmacy });
  } catch (error) {
    console.error('Error getting default pharmacy:', error);
    return c.json({ error: `Failed to get default pharmacy: ${error.message}` }, 500);
  }
});

// Get user's provider connections
app.get("/make-server-0d065801/providers/connections", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const type = c.req.query('type') as "doctor" | "pharmacy" | undefined;
    const connections = await providers.getUserConnections(userId, type);
    return c.json({ connections });
  } catch (error) {
    console.error('Error getting connections:', error);
    return c.json({ error: `Failed to get connections: ${error.message}` }, 500);
  }
});

// Check if connected with a provider
app.get("/make-server-0d065801/providers/:providerId/connected", async (c) => {
  try {
    const userId = await getAuthenticatedUserId(c);
    if (!userId || userId === 'demo-user') {
      return c.json({ connected: false });
    }
    
    const providerId = c.req.param('providerId');
    const connected = await providers.isConnected(userId, providerId);
    return c.json({ connected });
  } catch (error) {
    console.error('Error checking connection:', error);
    return c.json({ error: `Failed to check connection: ${error.message}` }, 500);
  }
});

// Initialize press data on startup
(async () => {
  try {
    console.log('Resetting press articles to default...');
    await press.resetPressArticles();
    console.log('Press articles reset successfully!');
    
    // Initialize other press data if needed
    await press.initializePress();
  } catch (error) {
    console.error('Error initializing press data:', error);
  }
})();

Deno.serve(app.fetch);