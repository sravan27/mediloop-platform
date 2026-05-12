# Blog Features Documentation

## Overview
The Mediloop blog system includes 124 professional health articles with interactive features including likes, ratings, and comments.

## Interactive Features

### 1. **Like System**
- Users can like articles they find helpful
- Each article displays total like count
- One-click interaction with visual feedback

### 2. **Star Rating System (1-5 stars)**
- Users can rate articles on a 5-star scale
- Displays average rating and total number of ratings
- Hover effects for better UX
- One rating per user session

### 3. **Comment System**
- Users can post comments on articles
- Requires name and comment text
- Comments display with timestamp
- Real-time comment count
- Persistent storage

## Resetting Articles (Unique Images Fix)

If articles are showing duplicate images, you need to reset the article database to generate new unique images.

### How to Reset Articles:

1. **Open Browser Console** (F12 or Right-click > Inspect > Console)

2. **Run this command:**
   ```javascript
   await window.resetArticles()
   ```

3. **Reload the page** to see articles with unique images

### What Happens During Reset:
- All existing articles are deleted from the database
- New articles are generated with 124 completely unique images
- Each article gets its own sequential image (no duplicates)
- Likes, ratings, and comments are reset

### Technical Details:
- Total Articles: 124
- Categories: 10 (Mental Health, Nutrition, Fitness, Chronic Disease, Preventive Care, Telemedicine, Women's Health, Men's Health, Pediatrics, Senior Health)
- Unique Images: 124 (one per article, guaranteed no duplicates)
- Storage: Supabase KV Store

## API Endpoints

### Article Management
- `GET /articles` - Get all articles
- `GET /articles/:id` - Get specific article
- `GET /articles/category/:category` - Get articles by category
- `GET /articles/featured` - Get featured articles
- `POST /articles/reset` - Reset all articles (generates new data)

### Interactions
- `POST /articles/:id/like` - Like an article
- `POST /articles/:id/rating` - Rate an article (1-5 stars)
- `POST /articles/:id/comments` - Add comment to article
- `GET /articles/:id/comments` - Get article comments

## User Interface

### Article Detail Page Sections:
1. **Header** - Title, category, read time, publish date
2. **Author Info** - Profile picture, name, role
3. **Featured Image** - Unique article image
4. **Article Content** - Formatted markdown content
5. **Engagement Section** - Like button and star rating
6. **Tags** - Related topic badges
7. **Comments Section** - Post and view comments
8. **Share Options** - Facebook, Twitter, LinkedIn
9. **Medical Disclaimer** - Important legal notice
10. **CTA** - Book consultation call-to-action

## Notes
- All interactions are persistent (stored in database)
- Comments require both name and content
- Star ratings are limited to one per user session
- Like button can only be clicked once per session
- All features include loading states and error handling
