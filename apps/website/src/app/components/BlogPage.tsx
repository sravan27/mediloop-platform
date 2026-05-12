import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Calendar, Clock, ArrowRight, BookOpen, TrendingUp, Heart, Activity, Brain, Pill, Shield, User, Filter, X, Sparkles, Loader2, FileText, Eye, ArrowUpDown } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "./ui/pagination";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { getAllArticles, formatDate, type Article } from "../utils/articles";

export function BlogPage() {
  const navigate = useNavigate();
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchKeyword, setSearchKeyword] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState<"date" | "popular">("date");
  const [showFilters, setShowFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const articlesPerPage = 9;

  // Fetch articles on mount
  useEffect(() => {
    const abortController = new AbortController();
    
    async function loadArticles() {
      try {
        setLoading(true);
        const data = await getAllArticles(abortController.signal);
        
        if (!abortController.signal.aborted) {
          setArticles(data);
          setError(null);
        }
      } catch (err: any) {
        if (err.name === 'AbortError') {
          return;
        }
        console.error('Failed to load articles:', err);
        if (!abortController.signal.aborted) {
          setError('Failed to load articles. Please try again later.');
        }
      } finally {
        if (!abortController.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadArticles();
    
    return () => {
      abortController.abort();
    };
  }, []);

  const categories = [
    "All Categories",
    "Mental Health",
    "Nutrition",
    "Fitness",
    "Chronic Disease",
    "Preventive Care",
    "Telemedicine",
    "Women's Health",
    "Men's Health",
    "Pediatrics",
    "Senior Health"
  ];

  const categoryIcons: Record<string, any> = {
    "Mental Health": Brain,
    "Nutrition": Heart,
    "Fitness": Activity,
    "Chronic Disease": Pill,
    "Preventive Care": Shield,
    "Telemedicine": BookOpen,
    "Women's Health": User,
    "Men's Health": User,
    "Pediatrics": User,
    "Senior Health": User
  };

  const categoryColors: Record<string, string> = {
    "Mental Health": "bg-purple-100 text-purple-700 hover:bg-purple-100",
    "Nutrition": "bg-green-100 text-green-700 hover:bg-green-100",
    "Fitness": "bg-blue-100 text-blue-700 hover:bg-blue-100",
    "Chronic Disease": "bg-red-100 text-red-700 hover:bg-red-100",
    "Preventive Care": "bg-teal-100 text-teal-700 hover:bg-teal-100",
    "Telemedicine": "bg-cyan-100 text-cyan-700 hover:bg-cyan-100",
    "Women's Health": "bg-pink-100 text-pink-700 hover:bg-pink-100",
    "Men's Health": "bg-indigo-100 text-indigo-700 hover:bg-indigo-100",
    "Pediatrics": "bg-yellow-100 text-yellow-700 hover:bg-yellow-100",
    "Senior Health": "bg-orange-100 text-orange-700 hover:bg-orange-100"
  };

  // Filter and sort articles
  const filteredArticles = articles
    .filter((article) => {
      const matchesKeyword = searchKeyword === "" || 
        article.title.toLowerCase().includes(searchKeyword.toLowerCase()) ||
        article.excerpt.toLowerCase().includes(searchKeyword.toLowerCase()) ||
        article.category.toLowerCase().includes(searchKeyword.toLowerCase()) ||
        article.tags.some(tag => tag.toLowerCase().includes(searchKeyword.toLowerCase()));
      
      const matchesCategory = selectedCategory === "all" || 
        article.category.toLowerCase() === selectedCategory.toLowerCase();
      
      return matchesKeyword && matchesCategory;
    })
    .sort((a, b) => {
      if (sortBy === "date") {
        return new Date(b.publishedDate).getTime() - new Date(a.publishedDate).getTime();
      }
      // For "popular", use featured status first, then date
      if (a.featured && !b.featured) return -1;
      if (!a.featured && b.featured) return 1;
      return new Date(b.publishedDate).getTime() - new Date(a.publishedDate).getTime();
    });

  // Calculate pagination
  const totalPages = Math.ceil(filteredArticles.length / articlesPerPage);
  const indexOfLastArticle = currentPage * articlesPerPage;
  const indexOfFirstArticle = indexOfLastArticle - articlesPerPage;
  const currentArticles = filteredArticles.slice(indexOfFirstArticle, indexOfLastArticle);

  const hasActiveFilters = searchKeyword !== "" || selectedCategory !== "all";

  const clearFilters = () => {
    setSearchKeyword("");
    setSelectedCategory("all");
    setCurrentPage(1);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchKeyword, selectedCategory, sortBy]);

  // Get recent articles
  const recentArticles = [...articles]
    .sort((a, b) => new Date(b.publishedDate).getTime() - new Date(a.publishedDate).getTime())
    .slice(0, 5);

  // Get category counts
  const categoryCounts = articles.reduce((acc, article) => {
    acc[article.category] = (acc[article.category] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) pages.push(i);
        pages.push('ellipsis');
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push('ellipsis');
        for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        pages.push('ellipsis');
        for (let i = currentPage - 1; i <= currentPage + 1; i++) pages.push(i);
        pages.push('ellipsis');
        pages.push(totalPages);
      }
    }

    return pages;
  };

  // Get featured articles
  const featuredArticles = articles.filter(a => a.featured).slice(0, 3);

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-gray-50 to-white">
      {/* Hero Section */}
      <div className="relative overflow-hidden" style={{
        background: 'linear-gradient(135deg, #0d9488 0%, #06b6d4 50%, #3b82f6 100%)'
      }}>
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-96 h-96 bg-white rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-white rounded-full blur-3xl"></div>
        </div>
        
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <Badge className="bg-white/20 text-white hover:bg-white/30 border-white/30">
              <Sparkles className="w-3 h-3 mr-1" />
              Health Blog
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl text-white">
              Your Health Knowledge Hub
            </h1>
            <p className="text-xl text-white/90">
              Expert medical insights, wellness tips, and the latest healthcare news from trusted professionals.
            </p>
            
            {/* Stats */}
            <div className="flex flex-wrap justify-center gap-8 pt-8">
              <div className="text-center">
                <div className="text-3xl text-white">{articles.length}+</div>
                <div className="text-sm text-white/80">Articles</div>
              </div>
              <div className="text-center">
                <div className="text-3xl text-white">10</div>
                <div className="text-sm text-white/80">Categories</div>
              </div>
              <div className="text-center">
                <div className="text-3xl text-white">50K+</div>
                <div className="text-sm text-white/80">Readers</div>
              </div>
              <div className="text-center">
                <div className="text-3xl text-white">Weekly</div>
                <div className="text-sm text-white/80">Updates</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Main Content Area */}
          <div className="flex-1 min-w-0">
            {/* Featured Articles */}
            {!loading && featuredArticles.length > 0 && (
          <div className="mb-16">
            <div className="flex items-center gap-3 mb-8">
              <TrendingUp className="w-6 h-6 text-teal-600" />
              <h2 className="text-3xl text-gray-900">Featured Articles</h2>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {featuredArticles.map((article) => (
                <Card
                  key={article.id}
                  className="rounded-3xl border-gray-200 overflow-hidden hover:shadow-2xl transition-all duration-300 cursor-pointer group"
                  onClick={() => navigate(`/blog/${article.id}`)}
                >
                  <div className="aspect-video relative overflow-hidden">
                    <ImageWithFallback
                      src={article.image}
                      alt={article.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-4 left-4">
                      <Badge className="bg-teal-600 text-white hover:bg-teal-600">
                        Featured
                      </Badge>
                    </div>
                  </div>
                  <div className="p-6 space-y-4">
                    <div className="flex items-center gap-3">
                      <Badge className={`rounded-full ${categoryColors[article.category] || 'bg-gray-100 text-gray-700'}`}>
                        {article.category}
                      </Badge>
                      <span className="text-sm text-gray-500">{article.readTime}</span>
                    </div>
                    <h3 className="text-xl text-gray-900 group-hover:text-teal-600 transition-colors line-clamp-2">
                      {article.title}
                    </h3>
                    <p className="text-gray-600 line-clamp-2">{article.excerpt}</p>
                    <div className="flex items-center gap-3 pt-4 border-t border-gray-100">
                      <ImageWithFallback
                        src={article.authorImage}
                        alt={article.author}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                      <div>
                        <p className="text-sm text-gray-900">{article.author}</p>
                        <p className="text-xs text-gray-500">{article.authorRole}</p>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Filters Section */}
        <div className="bg-white rounded-3xl border border-gray-200 p-6 mb-8" id="all-articles">
          <div className="flex flex-col lg:flex-row gap-4">
            {/* Search */}
            <div className="flex-1">
              <Label htmlFor="search" className="sr-only">Search articles</Label>
              <div className="relative">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <Input
                  id="search"
                  type="text"
                  placeholder="Search articles by title, topic, or keyword..."
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  className="pl-12 !h-14 rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* Desktop Category Filter */}
            <div className="hidden lg:block w-64">
              <Label htmlFor="category" className="sr-only">Category</Label>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger id="category" className="!h-14 rounded-xl border-gray-200">
                  <div className="flex items-center gap-2">
                    <Filter className="w-5 h-5 text-gray-400" />
                    <SelectValue placeholder="All Categories" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  {categories.map((category) => (
                    <SelectItem 
                      key={category} 
                      value={category === "All Categories" ? "all" : category}
                      className="hover:bg-teal-50 focus:bg-teal-50"
                    >
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Sort By */}
            <div className="hidden lg:block w-48">
              <Label htmlFor="sort" className="sr-only">Sort By</Label>
              <Select value={sortBy} onValueChange={(value) => setSortBy(value as "date" | "popular")}>
                <SelectTrigger id="sort" className="!h-14 rounded-xl border-gray-200">
                  <div className="flex items-center gap-2">
                    <ArrowUpDown className="w-5 h-5 text-gray-400" />
                    <SelectValue />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date">Latest First</SelectItem>
                  <SelectItem value="popular">Most Popular</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Mobile Filter Toggle */}
            <Button
              variant="outline"
              className="lg:hidden !h-14 rounded-xl border-gray-200"
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter className="w-5 h-5 mr-2" />
              Filters
              {hasActiveFilters && (
                <Badge className="ml-2 bg-teal-600 text-white">
                  {(searchKeyword !== "" ? 1 : 0) + (selectedCategory !== "all" ? 1 : 0)}
                </Badge>
              )}
            </Button>
          </div>

          {/* Mobile Filters */}
          {showFilters && (
            <div className="lg:hidden mt-4 pt-4 border-t border-gray-200 space-y-4">
              <div>
                <Label htmlFor="mobile-category" className="text-sm text-gray-700 mb-2 block">
                  Category
                </Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger id="mobile-category" className="!h-12 rounded-xl">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem 
                        key={category} 
                        value={category === "All Categories" ? "all" : category}
                      >
                        {category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label htmlFor="mobile-sort" className="text-sm text-gray-700 mb-2 block">
                  Sort By
                </Label>
                <Select value={sortBy} onValueChange={(value) => setSortBy(value as "date" | "popular")}>
                  <SelectTrigger id="mobile-sort" className="!h-12 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="date">Latest First</SelectItem>
                    <SelectItem value="popular">Most Popular</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Active Filters */}
          {hasActiveFilters && (
            <div className="mt-4 pt-4 border-t border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-gray-600">Active filters:</span>
                  {searchKeyword && (
                    <Badge variant="secondary" className="rounded-full">
                      Search: {searchKeyword}
                      <X 
                        className="w-3 h-3 ml-1 cursor-pointer" 
                        onClick={() => setSearchKeyword("")}
                      />
                    </Badge>
                  )}
                  {selectedCategory !== "all" && (
                    <Badge variant="secondary" className="rounded-full">
                      {selectedCategory}
                      <X 
                        className="w-3 h-3 ml-1 cursor-pointer" 
                        onClick={() => setSelectedCategory("all")}
                      />
                    </Badge>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="text-teal-600 hover:text-teal-700 hover:bg-teal-50"
                >
                  Clear all
                </Button>
              </div>
            </div>
          )}
        </div>

            {/* Loading State */}
            {loading && (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-12 h-12 text-teal-600 animate-spin mb-4" />
            <p className="text-gray-600">Loading articles...</p>
            </div>
            )}

            {/* Error State */}
            {error && (
          <Card className="rounded-3xl border-red-200 bg-red-50 p-12 text-center">
            <div className="max-w-md mx-auto space-y-4">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                <X className="w-8 h-8 text-red-600" />
              </div>
              <h3 className="text-xl text-gray-900">Error Loading Articles</h3>
              <p className="text-gray-600">{error}</p>
              <Button
                onClick={() => window.location.reload()}
                className="bg-teal-600 hover:bg-teal-700 text-white"
              >
                Retry
              </Button>
            </div>
          </Card>
        )}

        {/* Articles Grid */}
        {!loading && !error && (
          <>
            {/* Results count */}
            <div className="mb-6 flex items-center justify-between">
              <p className="text-gray-600">
                Showing <span className="text-gray-900">{currentArticles.length}</span> of{" "}
                <span className="text-gray-900">{filteredArticles.length}</span> articles
              </p>
            </div>

            {filteredArticles.length === 0 ? (
              <Card className="rounded-3xl border-gray-200 p-12 text-center">
                <div className="max-w-md mx-auto space-y-4">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto">
                    <Search className="w-8 h-8 text-gray-400" />
                  </div>
                  <h3 className="text-xl text-gray-900">No articles found</h3>
                  <p className="text-gray-600">
                    Try adjusting your filters or search terms to find more articles.
                  </p>
                  <Button
                    onClick={clearFilters}
                    variant="outline"
                    className="rounded-xl"
                  >
                    Clear Filters
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-12">
                {currentArticles.map((article) => {
                  const CategoryIcon = categoryIcons[article.category] || BookOpen;
                  
                  return (
                    <Card
                      key={article.id}
                      className="rounded-3xl border-gray-200 overflow-hidden hover:shadow-2xl transition-all duration-300 cursor-pointer group"
                      onClick={() => navigate(`/blog/${article.id}`)}
                    >
                      <div className="aspect-video relative overflow-hidden">
                        <ImageWithFallback
                          src={article.image}
                          alt={article.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="p-6 space-y-4">
                        <div className="flex items-center gap-3">
                          <Badge className={`rounded-full ${categoryColors[article.category] || 'bg-gray-100 text-gray-700'}`}>
                            <CategoryIcon className="w-3 h-3 mr-1" />
                            {article.category}
                          </Badge>
                          <div className="flex items-center gap-1 text-sm text-gray-500">
                            <Clock className="w-4 h-4" />
                            {article.readTime}
                          </div>
                        </div>
                        
                        <h3 className="text-xl text-gray-900 group-hover:text-teal-600 transition-colors line-clamp-2">
                          {article.title}
                        </h3>
                        
                        <p className="text-gray-600 line-clamp-3">
                          {article.excerpt}
                        </p>

                        <div className="flex flex-wrap gap-2">
                          {article.tags.slice(0, 3).map((tag, index) => (
                            <Badge key={index} variant="outline" className="text-xs rounded-full">
                              {tag}
                            </Badge>
                          ))}
                        </div>

                        <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                          <div className="flex items-center gap-3">
                            <ImageWithFallback
                              src={article.authorImage}
                              alt={article.author}
                              className="w-10 h-10 rounded-full object-cover"
                            />
                            <div>
                              <p className="text-sm text-gray-900">{article.author}</p>
                              <p className="text-xs text-gray-500">{formatDate(article.publishedDate)}</p>
                            </div>
                          </div>
                          <ArrowRight className="w-5 h-5 text-teal-600 group-hover:translate-x-1 transition-transform" />
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {filteredArticles.length > 0 && totalPages > 1 && (
              <div className="mt-12">
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious 
                        onClick={() => {
                          if (currentPage > 1) {
                            setCurrentPage(currentPage - 1);
                            document.getElementById('all-articles')?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                        className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                      />
                    </PaginationItem>
                    
                    {getPageNumbers().map((pageNum, index) => (
                      pageNum === 'ellipsis' ? (
                        <PaginationItem key={`ellipsis-${index}`}>
                          <PaginationEllipsis />
                        </PaginationItem>
                      ) : (
                        <PaginationItem key={pageNum}>
                          <PaginationLink
                            onClick={() => {
                              setCurrentPage(pageNum as number);
                              document.getElementById('all-articles')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            isActive={currentPage === pageNum}
                            className="cursor-pointer"
                          >
                            {pageNum}
                          </PaginationLink>
                        </PaginationItem>
                      )
                    ))}

                    <PaginationItem>
                      <PaginationNext 
                        onClick={() => {
                          if (currentPage < totalPages) {
                            setCurrentPage(currentPage + 1);
                            document.getElementById('all-articles')?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                        className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </>
        )}

            {/* CTA Section */}
            {!loading && !error && (
              <Card className="rounded-3xl border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-12 text-center mt-16">
                <div className="max-w-2xl mx-auto space-y-6">
                  <h2 className="text-3xl text-gray-900">
                    Stay Updated with Health News
                  </h2>
                  <p className="text-xl text-gray-600">
                    Subscribe to our newsletter for the latest health insights and wellness tips delivered to your inbox.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
                    <Input
                      type="email"
                      placeholder="Enter your email"
                      className="!h-12 rounded-xl"
                    />
                    <Button className="bg-teal-600 hover:bg-teal-700 text-white !h-12 rounded-xl px-8 whitespace-nowrap">
                      Subscribe
                    </Button>
                  </div>
                  <p className="text-sm text-gray-500">
                    Join over 50,000 subscribers. Unsubscribe anytime.
                  </p>
                </div>
              </Card>
            )}
          </div>

          {/* Sidebar */}
          <aside className="hidden lg:block lg:w-80 space-y-6">
            {/* Recent Articles */}
            {!loading && recentArticles.length > 0 && (
              <Card className="rounded-3xl border-gray-200 p-6">
                <div className="flex items-center gap-2 mb-6">
                  <Clock className="w-5 h-5 text-teal-600" />
                  <h3 className="text-lg text-gray-900">Recent Articles</h3>
                </div>
                <div className="space-y-4">
                  {recentArticles.map((article) => (
                    <div
                      key={article.id}
                      onClick={() => navigate(`/blog/${article.id}`)}
                      className="group cursor-pointer pb-4 border-b border-gray-100 last:border-0 last:pb-0"
                    >
                      <Badge className={`text-xs rounded-full mb-2 ${categoryColors[article.category] || 'bg-gray-100 text-gray-700'}`}>
                        {article.category}
                      </Badge>
                      <h4 className="text-sm text-gray-900 line-clamp-2 group-hover:text-teal-600 transition-colors mb-1">
                        {article.title}
                      </h4>
                      <p className="text-xs text-gray-500">{formatDate(article.publishedDate)}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Categories */}
            {!loading && (
              <Card className="rounded-3xl border-gray-200 p-6">
                <div className="flex items-center gap-2 mb-6">
                  <Filter className="w-5 h-5 text-teal-600" />
                  <h3 className="text-lg text-gray-900">Categories</h3>
                </div>
                <div className="space-y-2">
                  {categories.slice(1).map((category) => {
                    const count = categoryCounts[category] || 0;
                    const Icon = categoryIcons[category] || BookOpen;
                    return (
                      <button
                        key={category}
                        onClick={() => {
                          setSelectedCategory(category);
                          document.getElementById('all-articles')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className={`w-full flex items-center justify-between p-3 rounded-xl transition-colors ${
                          selectedCategory === category
                            ? 'bg-teal-50 text-teal-700'
                            : 'hover:bg-gray-50 text-gray-700'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4" />
                          <span className="text-sm">{category}</span>
                        </div>
                        <Badge variant="secondary" className="text-xs">
                          {count}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Stats Card */}
            {!loading && (
              <Card className="rounded-3xl border-gray-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-teal-600" />
                    <h3 className="text-lg text-gray-900">Blog Stats</h3>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Total Articles</span>
                      <span className="text-lg text-gray-900">{articles.length}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Categories</span>
                      <span className="text-lg text-gray-900">{Object.keys(categoryCounts).length}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">This Month</span>
                      <span className="text-lg text-gray-900">
                        {articles.filter(a => {
                          const date = new Date(a.publishedDate);
                          const now = new Date();
                          return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
                        }).length}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}