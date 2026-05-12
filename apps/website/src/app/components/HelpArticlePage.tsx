import { getAllHelpArticles, getHelpArticleById, HelpArticle, formatDate } from "../utils/helpArticles";
import ReactMarkdown from "react-markdown";
import { projectId, publicAnonKey } from "../utils/supabase/client";
import { ImageWithFallback } from "./figma/ImageWithFallback";

export function HelpArticlePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [article, setArticle] = useState<HelpArticle | null>(null);
  const [allArticles, setAllArticles] = useState<HelpArticle[]>([]);
  const [relatedArticles, setRelatedArticles] = useState<HelpArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [wasHelpful, setWasHelpful] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [nextArticle, setNextArticle] = useState<HelpArticle | null>(null);
  const [prevArticle, setPrevArticle] = useState<HelpArticle | null>(null);

  useEffect(() => {
    const abortController = new AbortController();
    
    async function loadArticle() {
      if (!id) return;
      
      setLoading(true);
      try {
        const data = await getHelpArticleById(id, abortController.signal);
        
        if (abortController.signal.aborted) return;
        
        setArticle(data);
        
        const articles = await getAllHelpArticles(abortController.signal);
        
        if (abortController.signal.aborted) return;
        
        setAllArticles(articles);
        
        // Load related articles from the same category
        if (data) {
          const related = articles
            .filter(a => a.category === data.category && a.id !== id)
            .slice(0, 3);
          
          // If not enough articles in same category, fill with other articles
          if (related.length < 3) {
            const additionalArticles = articles
              .filter(a => a.id !== id && !related.find(r => r.id === a.id))
              .slice(0, 3 - related.length);
            related.push(...additionalArticles);
          }
          
          setRelatedArticles(related);
          
          // Find next and previous articles (same category preferably, or any article)
          const currentIndex = articles.findIndex(a => a.id === id);
          if (currentIndex !== -1) {
            const nextIdx = currentIndex + 1 < articles.length ? currentIndex + 1 : 0;
            const prevIdx = currentIndex - 1 >= 0 ? currentIndex - 1 : articles.length - 1;
            setNextArticle(articles[nextIdx]);
            setPrevArticle(articles[prevIdx]);
          }
        }
      } catch (error: any) {
        if (error.name === 'AbortError') {
          return;
        }
        console.error("Error loading help article:", error);
      } finally {
        if (!abortController.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadArticle();
    window.scrollTo(0, 0);
    
    return () => {
      abortController.abort();
    };
  }, [id]);

  const handleMarkHelpful = async () => {
    if (!id || wasHelpful) return;
    
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/help-articles/${id}/helpful`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        setWasHelpful(true);
        if (article) {
          setArticle({ ...article, helpful: data.helpful });
        }
      }
    } catch (error) {
      console.error("Error marking article as helpful:", error);
    }
  };

  // Group articles by category for sidebar
  const articlesByCategory = allArticles.reduce((acc, article) => {
    if (!acc[article.category]) {
      acc[article.category] = [];
    }
    acc[article.category].push(article);
    return acc;
  }, {} as Record<string, HelpArticle[]>);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-teal-50/30 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading help article...</p>
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-teal-50/30 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-3xl mb-4 text-gray-900">Article Not Found</h2>
          <p className="text-gray-600 mb-8">The help article you're looking for doesn't exist.</p>
          <Link to="/help">
            <Button className="bg-teal-600 hover:bg-teal-700 text-white">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Help Center
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-teal-50/30">
      {/* Hero Image Section */}
      <div className="relative h-[300px] lg:h-[400px] overflow-hidden bg-gradient-to-br from-teal-500 to-blue-600">
        <ImageWithFallback
          src={article.imageUrl}
          alt={article.title}
          className="w-full h-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-teal-600/80 to-blue-600/60"></div>
        
        {/* Hero Content */}
        <div className="absolute inset-0 flex items-center">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md rounded-full px-4 py-2 mb-4">
              <BookOpen className="w-4 h-4 text-white" />
              <span className="text-white text-sm">Help Article</span>
            </div>
            <Badge className="bg-white/90 text-teal-700 hover:bg-white/90 mb-4 backdrop-blur-sm">
              {article.category}
            </Badge>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl mb-4 text-white max-w-3xl">
              {article.title}
            </h1>
            <p className="text-lg text-white/90 max-w-2xl">
              {article.excerpt}
            </p>
          </div>
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center text-sm text-gray-600 space-x-2">
              <Link to="/help" className="hover:text-teal-600 transition-colors">
                Help Center
              </Link>
              <ChevronRight className="w-4 h-4" />
              <Link to={`/help?category=${encodeURIComponent(article.category)}`} className="hover:text-teal-600 transition-colors">
                {article.category}
              </Link>
              <ChevronRight className="w-4 h-4" />
              <span className="text-gray-900 truncate">{article.title}</span>
            </div>
            
            {/* Mobile Menu Toggle */}
            <Button
              variant="outline"
              size="sm"
              className="lg:hidden"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <Menu className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content with Sidebar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex gap-8">
          {/* Sidebar - Desktop */}
          <aside className="hidden lg:block w-80 flex-shrink-0">
            <div className="sticky top-8">
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 max-h-[calc(100vh-8rem)] overflow-y-auto">
                <Link to="/help" className="inline-flex items-center text-teal-600 hover:text-teal-700 mb-6">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to Help Center
                </Link>
                
                <h3 className="text-lg mb-4 text-gray-900">All Articles</h3>
                
                {Object.entries(articlesByCategory).map(([category, articles]) => (
                  <div key={category} className="mb-6">
                    <h4 className="text-sm text-gray-500 mb-2 uppercase tracking-wider">
                      {category}
                    </h4>
                    <div className="space-y-1">
                      {articles.map((a) => (
                        <Link
                          key={a.id}
                          to={`/help/${a.id}`}
                          className={`block px-3 py-2 rounded-lg text-sm transition-colors ${
                            a.id === id
                              ? 'bg-teal-50 text-teal-700 font-medium'
                              : 'text-gray-700 hover:bg-gray-100'
                          }`}
                        >
                          {a.title}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* Sidebar - Mobile Overlay */}
          {sidebarOpen && (
            <div className="lg:hidden fixed inset-0 z-50 bg-black/50" onClick={() => setSidebarOpen(false)}>
              <div
                className="absolute right-0 top-0 bottom-0 w-80 bg-white shadow-xl overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg text-gray-900">All Articles</h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSidebarOpen(false)}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  
                  {Object.entries(articlesByCategory).map(([category, articles]) => (
                    <div key={category} className="mb-6">
                      <h4 className="text-sm text-gray-500 mb-2 uppercase tracking-wider">
                        {category}
                      </h4>
                      <div className="space-y-1">
                        {articles.map((a) => (
                          <Link
                            key={a.id}
                            to={`/help/${a.id}`}
                            onClick={() => setSidebarOpen(false)}
                            className={`block px-3 py-2 rounded-lg text-sm transition-colors ${
                              a.id === id
                                ? 'bg-teal-50 text-teal-700 font-medium'
                                : 'text-gray-700 hover:bg-gray-100'
                            }`}
                          >
                            {a.title}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Article Content */}
          <div className="flex-1 min-w-0">
            {/* Article Meta */}
            <div className="mb-6 flex flex-wrap items-center gap-6 text-sm text-gray-600">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                <span>{article.readTime} read</span>
              </div>
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4" />
                <span>{article.views?.toLocaleString() || 0} views</span>
              </div>
              <div className="flex items-center gap-2">
                <ThumbsUp className="w-4 h-4" />
                <span>{article.helpful?.toLocaleString() || 0} found this helpful</span>
              </div>
              <div className="flex items-center gap-2">
                <span>Last updated: {formatDate(article.lastUpdated)}</span>
              </div>
            </div>

            {/* Article Body */}
            <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-8 lg:p-12">
              <div className="prose prose-lg max-w-none">
                <ReactMarkdown
                  components={{
                    h1: ({ children }) => (
                      <h1 className="text-3xl lg:text-4xl mb-6 text-gray-900">{children}</h1>
                    ),
                    h2: ({ children }) => (
                      <h2 className="text-2xl lg:text-3xl mt-12 mb-4 text-gray-900">{children}</h2>
                    ),
                    h3: ({ children }) => (
                      <h3 className="text-xl lg:text-2xl mt-8 mb-3 text-gray-900">{children}</h3>
                    ),
                    h4: ({ children }) => (
                      <h4 className="text-lg lg:text-xl mt-6 mb-2 text-gray-900">{children}</h4>
                    ),
                    p: ({ children }) => (
                      <p className="text-gray-700 leading-relaxed mb-4">{children}</p>
                    ),
                    ul: ({ children }) => (
                      <ul className="list-disc list-inside space-y-2 mb-6 text-gray-700">{children}</ul>
                    ),
                    ol: ({ children }) => (
                      <ol className="list-decimal list-inside space-y-2 mb-6 text-gray-700">{children}</ol>
                    ),
                    li: ({ children }) => (
                      <li className="text-gray-700">{children}</li>
                    ),
                    strong: ({ children }) => (
                      <strong className="text-gray-900">{children}</strong>
                    ),
                    a: ({ href, children }) => (
                      <a href={href} className="text-teal-600 hover:text-teal-700 underline">
                        {children}
                      </a>
                    ),
                  }}
                >
                  {article.content}
                </ReactMarkdown>
              </div>

              {/* Tags */}
              {article.tags && article.tags.length > 0 && (
                <div className="mt-12 pt-8 border-t border-gray-200">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Tag className="w-4 h-4 text-gray-500" />
                    {article.tags.map((tag, index) => (
                      <Badge key={index} variant="outline" className="text-gray-600 border-gray-300">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Was this helpful? */}
              <div className="mt-12 pt-8 border-t border-gray-200">
                <div className="text-center">
                  <h3 className="text-xl mb-4 text-gray-900">Was this article helpful?</h3>
                  <div className="flex gap-4 justify-center">
                    <Button
                      onClick={handleMarkHelpful}
                      disabled={wasHelpful}
                      className={`${
                        wasHelpful
                          ? 'bg-green-600 hover:bg-green-600'
                          : 'bg-teal-600 hover:bg-teal-700'
                      } text-white px-8`}
                    >
                      <ThumbsUp className="w-4 h-4 mr-2" />
                      {wasHelpful ? 'Thanks for your feedback!' : 'Yes, this helped'}
                    </Button>
                    <Link to="/contact">
                      <Button variant="outline" className="border-gray-300 text-gray-700 px-8">
                        Contact Support
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Next/Previous Navigation */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
              {prevArticle && (
                <Link to={`/help/${prevArticle.id}`}>
                  <Card className="p-6 hover:shadow-lg transition-all duration-300 border-2 hover:border-teal-500 rounded-2xl h-full">
                    <div className="flex items-start gap-3">
                      <ChevronLeft className="w-5 h-5 text-teal-600 flex-shrink-0 mt-1" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500 mb-1 uppercase tracking-wider">Previous</p>
                        <h4 className="text-gray-900 line-clamp-2 mb-1">{prevArticle.title}</h4>
                        <Badge className="bg-teal-100 text-teal-700 hover:bg-teal-100 text-xs">
                          {prevArticle.category}
                        </Badge>
                      </div>
                    </div>
                  </Card>
                </Link>
              )}
              
              {nextArticle && (
                <Link to={`/help/${nextArticle.id}`} className={prevArticle ? '' : 'md:col-start-2'}>
                  <Card className="p-6 hover:shadow-lg transition-all duration-300 border-2 hover:border-teal-500 rounded-2xl h-full">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0 text-right md:order-1">
                        <p className="text-xs text-gray-500 mb-1 uppercase tracking-wider">Next</p>
                        <h4 className="text-gray-900 line-clamp-2 mb-1">{nextArticle.title}</h4>
                        <Badge className="bg-teal-100 text-teal-700 hover:bg-teal-100 text-xs">
                          {nextArticle.category}
                        </Badge>
                      </div>
                      <ChevronRight className="w-5 h-5 text-teal-600 flex-shrink-0 mt-1 md:order-2" />
                    </div>
                  </Card>
                </Link>
              )}
            </div>

            {/* Related Articles with Images */}
            {relatedArticles.length > 0 && (
              <div className="mt-16">
                <h2 className="text-3xl mb-8 text-gray-900">Related Articles</h2>
                <div className="grid md:grid-cols-3 gap-6">
                  {relatedArticles.map((related) => (
                    <Link key={related.id} to={`/help/${related.id}`}>
                      <Card className="overflow-hidden hover:shadow-xl transition-all duration-300 border-2 hover:border-teal-500 rounded-2xl h-full">
                        {/* Article Image */}
                        <div className="relative h-40 overflow-hidden bg-gradient-to-br from-teal-100 to-blue-100">
                          <ImageWithFallback
                            src={related.imageUrl}
                            alt={related.title}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent"></div>
                        </div>
                        
                        <div className="p-6">
                          <Badge className="bg-teal-100 text-teal-700 hover:bg-teal-100 mb-3">
                            {related.category}
                          </Badge>
                          <h3 className="text-lg mb-2 text-gray-900 line-clamp-2">
                            {related.title}
                          </h3>
                          <p className="text-sm text-gray-600 mb-4 line-clamp-2">
                            {related.excerpt}
                          </p>
                          <div className="flex items-center text-sm text-gray-500">
                            <Clock className="w-4 h-4 mr-1" />
                            {related.readTime}
                          </div>
                        </div>
                      </Card>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Contact Support CTA */}
            <div className="mt-16">
              <Card className="p-8 bg-gradient-to-br from-teal-50 to-blue-50 border-teal-200 rounded-3xl text-center">
                <h3 className="text-2xl mb-4 text-gray-900">Still need help?</h3>
                <p className="text-gray-600 mb-6">
                  Our support team is ready to assist you with any questions.
                </p>
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <Link to="/contact">
                    <Button className="bg-teal-600 hover:bg-teal-700 text-white px-8">
                      Contact Support
                    </Button>
                  </Link>
                  <Link to="/help">
                    <Button variant="outline" className="border-gray-300 text-gray-700 px-8">
                      Browse All Articles
                    </Button>
                  </Link>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}