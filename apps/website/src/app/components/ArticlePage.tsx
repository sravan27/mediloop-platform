import { getArticleById, formatDate, type Article } from "../utils/articles";
import { projectId, publicAnonKey } from "../utils/supabase/client";
import ReactMarkdown from 'react-markdown';
import { toast } from "sonner";
import { useAuth } from "./AuthContext";
import { AuthDialog } from "./AuthDialog";
import { useParams, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Separator } from "./ui/separator";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { 
  ArrowLeft, 
  Clock, 
  Calendar, 
  BookmarkPlus, 
  Share2, 
  Lock, 
  Heart, 
  Star, 
  MessageSquare, 
  Send, 
  Loader2, 
  AlertCircle,
  Facebook,
  Twitter,
  Linkedin
} from "lucide-react";

interface Comment {
  id: string;
  articleId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export function ArticlePage() {
  const { articleId } = useParams<{ articleId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liked, setLiked] = useState(false);
  const [userRating, setUserRating] = useState(0);
  const [hoveredStar, setHoveredStar] = useState(0);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState({ authorName: '', content: '' });
  const [submittingComment, setSubmittingComment] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [articleId]);

  useEffect(() => {
    const abortController = new AbortController();
    
    async function loadArticle() {
      if (!articleId) {
        setError('Article ID not provided');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const data = await getArticleById(articleId, abortController.signal);
        
        if (abortController.signal.aborted) return;
        
        if (!data) {
          setError('Article not found');
        } else {
          setArticle(data);
          setError(null);
          loadComments(abortController.signal);
        }
      } catch (err: any) {
        if (err.name === 'AbortError') {
          return;
        }
        console.error('Failed to load article:', err);
        if (!abortController.signal.aborted) {
          setError('Failed to load article');
        }
      } finally {
        if (!abortController.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadArticle();
    
    return () => {
      abortController.abort();
    };
  }, [articleId]);

  async function loadComments(signal?: AbortSignal) {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/articles/${articleId}/comments`,
        {
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`
          },
          signal
        }
      );
      const data = await response.json();
      if (data.comments) {
        setComments(data.comments);
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return;
      }
      console.error('Failed to load comments:', err);
    }
  }

  async function handleLike() {
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      toast.error('Please sign in to like articles');
      return;
    }
    
    if (!article || liked) return;
    
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/articles/${articleId}/like`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
            'Content-Type': 'application/json'
          }
        }
      );
      
      const data = await response.json();
      if (data.success) {
        setArticle({ ...article, likes: data.likes });
        setLiked(true);
        toast.success('Thank you for liking this article!');
      }
    } catch (err) {
      console.error('Failed to like article:', err);
      toast.error('Failed to like article');
    }
  }

  async function handleRate(rating: number) {
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      toast.error('Please sign in to rate articles');
      return;
    }
    
    if (!article || userRating > 0) return;
    
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/articles/${articleId}/rating`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ rating })
        }
      );
      
      const data = await response.json();
      if (data.success) {
        setArticle({ 
          ...article, 
          averageRating: data.averageRating, 
          totalRatings: data.totalRatings 
        });
        setUserRating(rating);
        toast.success('Thank you for rating this article!');
      }
    } catch (err) {
      console.error('Failed to rate article:', err);
      toast.error('Failed to rate article');
    }
  }

  async function handleSubmitComment() {
    if (!isAuthenticated) {
      setAuthDialogOpen(true);
      toast.error('Please sign in to comment on articles');
      return;
    }
    
    if (!newComment.authorName.trim() || !newComment.content.trim()) {
      toast.error('Please fill in both name and comment');
      return;
    }

    setSubmittingComment(true);
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/articles/${articleId}/comments`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(newComment)
        }
      );
      
      const data = await response.json();
      if (data.success) {
        setComments([...comments, data.comment]);
        setNewComment({ authorName: '', content: '' });
        toast.success('Comment added successfully!');
      }
    } catch (err) {
      console.error('Failed to add comment:', err);
      toast.error('Failed to add comment');
    } finally {
      setSubmittingComment(false);
    }
  }

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-white via-gray-50 to-white flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto" />
          <p className="text-gray-600">Loading article...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error || !article) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-white via-gray-50 to-white">
        <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <Button
              variant="ghost"
              onClick={() => navigate("/blog")}
              className="text-teal-600 hover:text-teal-700 hover:bg-teal-50"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Blog
            </Button>
          </div>
        </div>
        
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <Card className="rounded-3xl border-red-200 bg-red-50 p-12 text-center">
            <div className="max-w-md mx-auto space-y-4">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                <AlertCircle className="w-8 h-8 text-red-600" />
              </div>
              <h1 className="text-2xl text-gray-900">Article Not Found</h1>
              <p className="text-gray-600">
                {error || "The article you're looking for doesn't exist or has been removed."}
              </p>
              <Button
                onClick={() => navigate("/blog")}
                className="bg-teal-600 hover:bg-teal-700 text-white"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Blog
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-gray-50 to-white">
      {/* Header Navigation */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Button
            variant="ghost"
            onClick={() => navigate("/blog")}
            className="text-teal-600 hover:text-teal-700 hover:bg-teal-50"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Blog
          </Button>
        </div>
      </div>

      {/* Article Header */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="space-y-6 mb-8">
          <div className="flex flex-wrap items-center gap-3">
            <Badge className="bg-teal-100 text-teal-700 hover:bg-teal-100">
              {article.category}
            </Badge>
            <div className="flex items-center gap-2 text-gray-600">
              <Clock className="w-4 h-4" />
              <span className="text-sm">{article.readTime}</span>
            </div>
            <div className="flex items-center gap-2 text-gray-600">
              <Calendar className="w-4 h-4" />
              <span className="text-sm">{formatDate(article.publishedDate)}</span>
            </div>
          </div>

          <h1 className="text-4xl sm:text-5xl text-gray-900 leading-tight">
            {article.title}
          </h1>

          <p className="text-xl text-gray-600 leading-relaxed">
            {article.excerpt}
          </p>

          {/* Author Info */}
          <div className="flex items-center justify-between py-6 border-y border-gray-200">
            <div className="flex items-center gap-4">
              <ImageWithFallback
                src={article.authorImage}
                alt={article.author}
                className="w-14 h-14 rounded-full object-cover"
              />
              <div>
                <p className="text-lg text-gray-900">{article.author}</p>
                <p className="text-sm text-gray-600">{article.authorRole}</p>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl hover:bg-gray-50"
              >
                <BookmarkPlus className="w-4 h-4 mr-2" />
                Save
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl hover:bg-gray-50"
              >
                <Share2 className="w-4 h-4 mr-2" />
                Share
              </Button>
            </div>
          </div>
        </div>

        {/* Featured Image */}
        <div className="mb-12">
          <div className="aspect-video rounded-3xl overflow-hidden">
            <ImageWithFallback
              src={article.image}
              alt={article.title}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Article Content */}
        <div className="relative mb-12">
          {/* Content Preview or Full Content */}
          <div className="prose prose-lg max-w-none">
            <ReactMarkdown
              components={{
                h1: ({ children }) => (
                  <h1 className="text-4xl text-gray-900 mb-6 mt-8">{children}</h1>
                ),
                h2: ({ children }) => (
                  <h2 className="text-3xl text-gray-900 mb-4 mt-8">{children}</h2>
                ),
                h3: ({ children }) => (
                  <h3 className="text-2xl text-gray-900 mb-3 mt-6">{children}</h3>
                ),
                p: ({ children }) => (
                  <p className="text-lg text-gray-700 leading-relaxed mb-6">{children}</p>
                ),
                ul: ({ children }) => (
                  <ul className="list-disc list-inside space-y-2 mb-6 text-gray-700">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="list-decimal list-inside space-y-2 mb-6 text-gray-700">{children}</ol>
                ),
                li: ({ children }) => (
                  <li className="text-lg text-gray-700 ml-4">{children}</li>
                ),
                strong: ({ children }) => (
                  <strong className="text-gray-900">{children}</strong>
                ),
                blockquote: ({ children }) => (
                  <blockquote className="border-l-4 border-teal-600 pl-6 py-2 my-6 italic text-gray-700">
                    {children}
                  </blockquote>
                ),
                hr: () => (
                  <hr className="my-8 border-gray-200" />
                ),
              }}
            >
              {isAuthenticated 
                ? article.content 
                : article.content.split('\n\n').slice(0, 8).join('\n\n')
              }
            </ReactMarkdown>
          </div>

          {/* Content Gate Overlay for Non-Authenticated Users */}
          {!isAuthenticated && (
            <div className="relative">
              {/* Blur Effect */}
              <div 
                className="absolute -top-32 left-0 right-0 h-96 pointer-events-none"
                style={{
                  background: 'linear-gradient(to bottom, rgba(255,255,255,0) 0%, rgba(255,255,255,0.1) 15%, rgba(255,255,255,0.25) 30%, rgba(255,255,255,0.4) 45%, rgba(255,255,255,0.6) 60%, rgba(255,255,255,0.85) 75%, rgba(255,255,255,1) 100%)',
                  backdropFilter: 'blur(2px)'
                }}
              />
              
              {/* CTA Card */}
              <div className="relative pt-24 pb-12">
                <Card className="max-w-2xl mx-auto rounded-3xl border-2 border-teal-100 bg-white shadow-2xl p-8 sm:p-12 text-center">
                  <div className="w-16 h-16 bg-gradient-to-br from-teal-500 to-cyan-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Lock className="w-8 h-8 text-white" />
                  </div>
                  
                  <h3 className="text-3xl text-gray-900 mb-4">
                    Continue Reading
                  </h3>
                  
                  <p className="text-lg text-gray-600 mb-8 max-w-lg mx-auto">
                    Sign up or log in to unlock the full article and get access to our entire library of {' '}
                    <span className="text-teal-600">124 professional health articles</span> across 10 medical categories.
                  </p>

                  <div className="flex flex-col sm:flex-row gap-4 justify-center mb-6">
                    <Button
                      size="lg"
                      onClick={() => setAuthDialogOpen(true)}
                      className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white px-8 py-6 rounded-xl text-lg"
                    >
                      Sign Up - It's Free
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      onClick={() => setAuthDialogOpen(true)}
                      className="border-2 border-gray-300 hover:border-teal-600 hover:text-teal-600 px-8 py-6 rounded-xl text-lg"
                    >
                      Log In
                    </Button>
                  </div>

                  <div className="flex items-center justify-center gap-8 text-sm text-gray-600">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-teal-600 rounded-full" />
                      <span>Free forever</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-teal-600 rounded-full" />
                      <span>No credit card</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-teal-600 rounded-full" />
                      <span>Unlimited access</span>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          )}
        </div>

        <Separator className="my-8" />

        {/* Engagement Section - Likes and Ratings */}
        <Card className="rounded-3xl border-gray-200 p-8 mb-8">
          <h3 className="text-2xl text-gray-900 mb-6">Did you find this article helpful?</h3>
          
          {!isAuthenticated && (
            <div className="mb-4 p-4 bg-teal-50 border border-teal-200 rounded-xl">
              <p className="text-sm text-teal-800">
                Please{' '}
                <button 
                  onClick={() => setAuthDialogOpen(true)}
                  className="underline hover:text-teal-600 font-medium"
                >
                  sign in
                </button>
                {' '}to like or rate this article
              </p>
            </div>
          )}
          
          <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center justify-between">
            {/* Like Button */}
            <div className="flex items-center gap-4">
              <Button
                onClick={handleLike}
                disabled={liked || !isAuthenticated}
                className={`rounded-xl ${liked ? 'bg-pink-600 hover:bg-pink-700' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'} disabled:opacity-50`}
              >
                <Heart className={`w-5 h-5 mr-2 ${liked ? 'fill-current' : ''}`} />
                {liked ? 'Liked' : 'Like'} {article.likes ? `(${article.likes})` : ''}
              </Button>
            </div>

            {/* Star Rating */}
            <div className="flex flex-col items-start sm:items-end gap-2">
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => handleRate(star)}
                    onMouseEnter={() => isAuthenticated ? setHoveredStar(star) : null}
                    onMouseLeave={() => setHoveredStar(0)}
                    disabled={userRating > 0 || !isAuthenticated}
                    className="transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= (hoveredStar || userRating)
                          ? 'fill-yellow-400 text-yellow-400'
                          : 'text-gray-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
              {article.averageRating && article.totalRatings ? (
                <p className="text-sm text-gray-600">
                  {article.averageRating.toFixed(1)} ({article.totalRatings} {article.totalRatings === 1 ? 'rating' : 'ratings'})
                </p>
              ) : (
                <p className="text-sm text-gray-600">Be the first to rate</p>
              )}
            </div>
          </div>
        </Card>

        {/* Tags */}
        {article.tags && article.tags.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg text-gray-900 mb-4">Related Topics</h3>
            <div className="flex flex-wrap gap-2">
              {article.tags.map((tag, index) => (
                <Badge key={index} variant="secondary" className="rounded-full text-sm">
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <Separator className="my-8" />

        {/* Comments Section */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-6">
            <MessageSquare className="w-6 h-6 text-gray-700" />
            <h3 className="text-2xl text-gray-900">
              Comments ({comments.length})
            </h3>
          </div>

          {/* Add Comment Form */}
          <Card className="rounded-3xl border-gray-200 p-6 mb-6">
            <h4 className="text-lg text-gray-900 mb-4">Leave a comment</h4>
            {!isAuthenticated && (
              <div className="mb-4 p-4 bg-teal-50 border border-teal-200 rounded-xl">
                <p className="text-sm text-teal-800">
                  Please{' '}
                  <button 
                    onClick={() => setAuthDialogOpen(true)}
                    className="underline hover:text-teal-600 font-medium"
                  >
                    sign in
                  </button>
                  {' '}to leave a comment
                </p>
              </div>
            )}
            <div className="space-y-4">
              <Input
                placeholder="Your name"
                value={newComment.authorName}
                onChange={(e) => setNewComment({ ...newComment, authorName: e.target.value })}
                className="rounded-xl"
                disabled={!isAuthenticated}
              />
              <Textarea
                placeholder="Share your thoughts..."
                value={newComment.content}
                onChange={(e) => setNewComment({ ...newComment, content: e.target.value })}
                className="rounded-xl min-h-[120px]"
                disabled={!isAuthenticated}
              />
              <Button
                onClick={handleSubmitComment}
                disabled={submittingComment || !isAuthenticated}
                className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl disabled:opacity-50"
              >
                {submittingComment ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Posting...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Post Comment
                  </>
                )}
              </Button>
            </div>
          </Card>

          {/* Display Comments */}
          <div className="space-y-4">
            {comments.length === 0 ? (
              <Card className="rounded-3xl border-gray-200 p-8 text-center">
                <p className="text-gray-600">No comments yet. Be the first to share your thoughts!</p>
              </Card>
            ) : (
              comments.map((comment) => (
                <Card key={comment.id} className="rounded-3xl border-gray-200 p-6">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center text-teal-700">
                      {comment.authorName.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <p className="text-gray-900">{comment.authorName}</p>
                        <span className="text-sm text-gray-500">
                          {new Date(comment.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-gray-700">{comment.content}</p>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>

        <Separator className="my-8" />

        {/* Share Section */}
        <Card className="rounded-3xl border-gray-200 p-8">
          <h3 className="text-xl text-gray-900 mb-4">Share this article</h3>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              className="rounded-xl hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700"
              onClick={() => window.open(`https://www.facebook.com/sharer/sharer.php?u=${window.location.href}`, '_blank')}
            >
              <Facebook className="w-4 h-4 mr-2" />
              Facebook
            </Button>
            <Button
              variant="outline"
              className="rounded-xl hover:bg-sky-50 hover:border-sky-200 hover:text-sky-700"
              onClick={() => window.open(`https://twitter.com/intent/tweet?url=${window.location.href}&text=${encodeURIComponent(article.title)}`, '_blank')}
            >
              <Twitter className="w-4 h-4 mr-2" />
              Twitter
            </Button>
            <Button
              variant="outline"
              className="rounded-xl hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700"
              onClick={() => window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${window.location.href}`, '_blank')}
            >
              <Linkedin className="w-4 h-4 mr-2" />
              LinkedIn
            </Button>
          </div>
        </Card>

        {/* Medical Disclaimer */}
        <Card className="rounded-3xl border-amber-200 bg-amber-50 p-6 mt-8">
          <p className="text-sm text-amber-900">
            <strong>Medical Disclaimer:</strong> This article is for informational purposes only and does not constitute medical advice. 
            Always consult with a qualified healthcare provider for personalized medical guidance and before making any health-related decisions.
          </p>
        </Card>

        {/* CTA */}
        <Card className="rounded-3xl border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-8 mt-8 text-center">
          <h3 className="text-2xl text-gray-900 mb-3">
            Need Medical Advice?
          </h3>
          <p className="text-gray-600 mb-6">
            Connect with experienced healthcare professionals through Mediloop for personalized care.
          </p>
          <Button 
            className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl px-8"
            onClick={() => navigate('/teleconsultations')}
          >
            Book a Consultation
          </Button>
        </Card>
      </div>

      {/* Auth Dialog */}
      <AuthDialog 
        open={authDialogOpen} 
        onOpenChange={setAuthDialogOpen}
        defaultTab="signup"
      />
    </div>
  );
}