import { useState, useEffect } from "react";
import { 
  Mail, 
  Download, 
  ExternalLink, 
  Calendar, 
  Tag, 
  Users, 
  Building2, 
  Newspaper, 
  MapPin, 
  Award,
  TrendingUp
} from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { Label } from "./ui/label";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { projectId, publicAnonKey } from "../utils/supabase/client";
import { toast } from "sonner";

interface PressArticle {
  id: string;
  publicationName: string;
  publicationLogo?: string;
  title: string;
  externalUrl: string;
  excerpt: string;
  publishDate: string;
  category: "award" | "feature" | "partnership" | "funding" | "other";
  tags: string[];
  featured: boolean;
}

interface PressRelease {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  publishDate: string;
  category: "product" | "partnership" | "funding" | "milestone" | "expansion";
  featured: boolean;
}

interface MediaKitAsset {
  id: string;
  name: string;
  description: string;
  type: "logo" | "screenshot" | "headshot" | "document";
  url: string;
  fileSize?: string;
}

interface CompanyFacts {
  foundedDate: string;
  numberOfUsers: string;
  numberOfProviders: string;
  numberOfPharmacies: string;
  countriesServed: string[];
  headquarters: string;
  boilerplate: string;
  milestones: Array<{
    year: string;
    title: string;
    description: string;
  }>;
  awards: Array<{
    year: string;
    title: string;
    organization: string;
    description?: string;
  }>;
}

const categoryColors = {
  award: "bg-yellow-100 text-yellow-700",
  feature: "bg-blue-100 text-blue-700",
  partnership: "bg-green-100 text-green-700",
  funding: "bg-purple-100 text-purple-700",
  other: "bg-gray-100 text-gray-700",
  product: "bg-teal-100 text-teal-700",
  milestone: "bg-indigo-100 text-indigo-700",
  expansion: "bg-pink-100 text-pink-700",
};

export function PressPage() {
  const [pressArticles, setPressArticles] = useState<PressArticle[]>([]);
  const [pressReleases, setPressReleases] = useState<PressRelease[]>([]);
  const [mediaKit, setMediaKit] = useState<MediaKitAsset[]>([]);
  const [companyFacts, setCompanyFacts] = useState<CompanyFacts | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [showContactForm, setShowContactForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    organization: "",
    phone: "",
    subject: "",
    message: "",
  });

  useEffect(() => {
    const abortController = new AbortController();
    fetchPressData(abortController.signal);
    
    return () => {
      abortController.abort();
    };
  }, []);

  const fetchPressData = async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      
      // Fetch press articles
      const articlesRes = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/articles`,
        { 
          headers: { "Authorization": `Bearer ${publicAnonKey}` },
          signal
        }
      );
      
      if (signal?.aborted) return;
      
      if (!articlesRes.ok) {
        console.error('Failed to fetch press articles:', articlesRes.status, articlesRes.statusText);
      }
      
      const articlesData = await articlesRes.json();
      
      if (signal?.aborted) return;
      
      console.log('Press articles fetched:', articlesData);
      setPressArticles(articlesData.articles || []);

      // Fetch press releases
      const releasesRes = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/releases`,
        { 
          headers: { "Authorization": `Bearer ${publicAnonKey}` },
          signal
        }
      );
      
      if (signal?.aborted) return;
      
      const releasesData = await releasesRes.json();
      
      if (signal?.aborted) return;
      
      console.log('Press releases fetched:', releasesData);
      setPressReleases(releasesData.releases || []);

      // Fetch media kit
      const mediaKitRes = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/media-kit`,
        { 
          headers: { "Authorization": `Bearer ${publicAnonKey}` },
          signal
        }
      );
      
      if (signal?.aborted) return;
      
      const mediaKitData = await mediaKitRes.json();
      
      if (signal?.aborted) return;
      
      setMediaKit(mediaKitData.assets || []);

      // Fetch company facts
      const factsRes = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/company-facts`,
        { 
          headers: { "Authorization": `Bearer ${publicAnonKey}` },
          signal
        }
      );
      
      if (signal?.aborted) return;
      
      const factsData = await factsRes.json();
      
      if (signal?.aborted) return;
      
      setCompanyFacts(factsData.facts);

    } catch (error: any) {
      if (error.name === 'AbortError') {
        return;
      }
      console.error("Error fetching press data:", error);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  const filteredArticles = selectedCategory === "all" 
    ? pressArticles 
    : pressArticles.filter(article => article.category === selectedCategory);

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmitContactForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/contact`,
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${publicAnonKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(formData),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to submit contact form");
      }

      toast.success("Thank you for contacting us! We'll get back to you shortly.");
      setShowContactForm(false);
      setFormData({
        name: "",
        email: "",
        organization: "",
        phone: "",
        subject: "",
        message: "",
      });
    } catch (error) {
      console.error("Error submitting contact form:", error);
      toast.error("Failed to submit your message. Please try again or email us directly at press@mediloop.com");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading press content...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-r from-teal-600 to-blue-600 text-white py-20">
        <div className="absolute inset-0 overflow-hidden">
          <ImageWithFallback
            src="https://images.unsplash.com/photo-1557804506-e969d7b32a4b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwcmVzcyUyMGNvbmZlcmVuY2UlMjBtZWRpYXxlbnwxfHx8fDE3NjI0NjQwNzZ8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
            alt="Press"
            className="w-full h-full object-cover opacity-20"
          />
        </div>
        <div className="max-w-7xl mx-auto px-6 lg:px-8 relative z-10">
          <div className="text-center">
            <h1 className="text-5xl mb-6">Press & Media</h1>
            <p className="text-xl max-w-3xl mx-auto mb-8 opacity-90">
              Latest news, press releases, and media resources about Mediloop's mission to transform healthcare
            </p>
            <div className="flex gap-4 justify-center">
              <Button 
                onClick={() => document.getElementById('press-contact')?.scrollIntoView({ behavior: 'smooth' })}
                className="bg-white text-teal-600 hover:bg-gray-100"
              >
                <Mail className="w-4 h-4 mr-2" />
                Contact Press Team
              </Button>
              <Button 
                onClick={() => document.getElementById('media-kit')?.scrollIntoView({ behavior: 'smooth' })}
                variant="outline"
                className="border-white text-white bg-white/10 backdrop-blur-sm hover:bg-white hover:text-teal-600 transition-all"
              >
                <Download className="w-4 h-4 mr-2" />
                Download Media Kit
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Section */}
      {filteredArticles.length > 0 && (
        <section className="py-16 bg-gradient-to-br from-gray-50 to-blue-50">
          <div className="max-w-7xl mx-auto px-6 lg:px-8">
            <div className="flex items-center gap-3 mb-8">
              <TrendingUp className="w-6 h-6 text-teal-600" />
              <h2 className="text-3xl">In the News</h2>
            </div>
            
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredArticles.slice(0, 3).map((article) => (
                <a 
                  key={article.id}
                  href={article.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  <Card className="rounded-3xl border-gray-200 p-8 hover:shadow-2xl transition-all duration-300 group cursor-pointer h-full flex flex-col">
                    <div className="flex items-start gap-4 mb-5">
                      {article.publicationLogo && (
                        <div className="w-16 h-16 rounded-2xl overflow-hidden shadow-lg flex-shrink-0 bg-white ring-2 ring-gray-100">
                          <ImageWithFallback
                            src={article.publicationLogo}
                            alt={article.publicationName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs uppercase tracking-wider text-gray-400 mb-2">{article.publicationName}</div>
                        <Badge className={`${categoryColors[article.category]} border-0 text-xs`}>
                          {article.category}
                        </Badge>
                      </div>
                    </div>
                    <h3 className="text-xl leading-tight mb-4 group-hover:text-teal-600 transition-colors line-clamp-3 min-h-[4.5rem]">{article.title}</h3>
                    <p className="text-gray-600 mb-5 line-clamp-3 text-sm leading-relaxed flex-grow">{article.excerpt}</p>
                    
                    <div className="flex items-center justify-between text-sm pt-4 border-t border-gray-200">
                      <span className="text-gray-400 flex items-center gap-1.5 text-xs">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(article.publishDate).toLocaleDateString('en-US', { 
                          month: 'short', 
                          day: 'numeric', 
                          year: 'numeric' 
                        })}
                      </span>
                      <span className="text-teal-600 group-hover:text-teal-700 flex items-center gap-1 group-hover:gap-2 transition-all text-xs">
                        Read Article <ExternalLink className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Card>
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Main Content Tabs */}
      <section className="py-16">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <Tabs defaultValue="coverage" className="w-full">
            <TabsList className="grid w-full grid-cols-4 mb-8">
              <TabsTrigger value="coverage">Media Coverage</TabsTrigger>
              <TabsTrigger value="releases">Press Releases</TabsTrigger>
              <TabsTrigger value="facts">Company Facts</TabsTrigger>
              <TabsTrigger value="media-kit">Media Kit</TabsTrigger>
            </TabsList>

            {/* Media Coverage Tab */}
            <TabsContent value="coverage">
              <div className="mb-6 flex gap-2 flex-wrap">
                <Button
                  variant={selectedCategory === "all" ? "default" : "outline"}
                  onClick={() => setSelectedCategory("all")}
                  size="sm"
                  className={selectedCategory === "all" ? "bg-teal-600 hover:bg-teal-700" : ""}
                >
                  All
                </Button>
                {["award", "feature", "partnership", "funding", "other"].map((category) => (
                  <Button
                    key={category}
                    variant={selectedCategory === category ? "default" : "outline"}
                    onClick={() => setSelectedCategory(category)}
                    size="sm"
                    className={selectedCategory === category ? "bg-teal-600 hover:bg-teal-700" : ""}
                  >
                    {category.charAt(0).toUpperCase() + category.slice(1)}
                  </Button>
                ))}
              </div>

              <div className="space-y-4">
                {filteredArticles.map((article) => (
                  <Card key={article.id} className="rounded-3xl border-gray-200 p-8 hover:shadow-2xl transition-all duration-300 cursor-pointer group">
                    <div className="flex gap-6">
                      {article.publicationLogo && (
                        <ImageWithFallback
                          src={article.publicationLogo}
                          alt={article.publicationName}
                          className="w-20 h-20 rounded-2xl object-cover flex-shrink-0 shadow-md"
                        />
                      )}
                      <div className="flex-1">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <div className="text-sm text-gray-500 mb-1">{article.publicationName}</div>
                            <h3 className="text-xl mb-2 group-hover:text-teal-600 transition-colors">{article.title}</h3>
                          </div>
                          <Badge className={categoryColors[article.category]}>
                            {article.category}
                          </Badge>
                        </div>
                        <p className="text-gray-600 mb-4 leading-relaxed">{article.excerpt}</p>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-4 text-sm text-gray-500">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              {new Date(article.publishDate).toLocaleDateString('en-US', { 
                                month: 'long', 
                                day: 'numeric', 
                                year: 'numeric' 
                              })}
                            </span>
                            {article.tags.length > 0 && (
                              <div className="flex items-center gap-1">
                                <Tag className="w-4 h-4" />
                                {article.tags.slice(0, 2).join(", ")}
                              </div>
                            )}
                          </div>
                          <a
                            href={article.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-teal-600 hover:text-teal-700 flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            Read Full Article <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* Press Releases Tab */}
            <TabsContent value="releases">
              <div className="space-y-6">
                {pressReleases.map((release) => (
                  <Card key={release.id} className="rounded-3xl border-gray-200 p-8 hover:shadow-2xl transition-all duration-300 group cursor-pointer">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-3">
                          <Badge className={`${categoryColors[release.category]} border-0`}>
                            {release.category}
                          </Badge>
                          {release.featured && (
                            <Badge className="bg-gradient-to-r from-red-500 to-pink-500 text-white border-0">
                              ⭐ Featured
                            </Badge>
                          )}
                        </div>
                        <h3 className="text-2xl mb-2 group-hover:text-teal-600 transition-colors">{release.title}</h3>
                      </div>
                      <div className="flex-shrink-0 ml-4 px-4 py-2 bg-gray-50 rounded-xl text-center">
                        <div className="text-2xl text-teal-600">
                          {new Date(release.publishDate).getDate()}
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(release.publishDate).toLocaleDateString('en-US', { 
                            month: 'short',
                            year: 'numeric'
                          })}
                        </div>
                      </div>
                    </div>
                    <p className="text-gray-600 mb-5 leading-relaxed">{release.excerpt}</p>
                    <div className="pt-4 border-t border-gray-200">
                      <Button 
                        variant="outline" 
                        size="sm"
                        className="text-teal-600 border-teal-600 hover:bg-teal-600 hover:text-white transition-all rounded-xl"
                      >
                        Read Full Release →
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </TabsContent>

            {/* Company Facts Tab */}
            <TabsContent value="facts">
              {companyFacts && (
                <div className="space-y-8">
                  {/* Company Overview */}
                  <Card className="p-8">
                    <h3 className="text-2xl mb-4">About Mediloop</h3>
                    <p className="text-gray-700 mb-6 leading-relaxed">{companyFacts.boilerplate}</p>
                    
                    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mt-8">
                      <div className="text-center p-4 bg-teal-50 rounded-xl">
                        <Users className="w-8 h-8 text-teal-600 mx-auto mb-2" />
                        <div className="text-3xl text-teal-600 mb-1">{companyFacts.numberOfUsers}</div>
                        <div className="text-sm text-gray-600">Active Users</div>
                      </div>
                      <div className="text-center p-4 bg-blue-50 rounded-xl">
                        <Building2 className="w-8 h-8 text-blue-600 mx-auto mb-2" />
                        <div className="text-3xl text-blue-600 mb-1">{companyFacts.numberOfProviders}</div>
                        <div className="text-sm text-gray-600">Healthcare Providers</div>
                      </div>
                      <div className="text-center p-4 bg-purple-50 rounded-xl">
                        <Newspaper className="w-8 h-8 text-purple-600 mx-auto mb-2" />
                        <div className="text-3xl text-purple-600 mb-1">{companyFacts.numberOfPharmacies}</div>
                        <div className="text-sm text-gray-600">Partner Pharmacies</div>
                      </div>
                      <div className="text-center p-4 bg-green-50 rounded-xl">
                        <MapPin className="w-8 h-8 text-green-600 mx-auto mb-2" />
                        <div className="text-3xl text-green-600 mb-1">{companyFacts.countriesServed.length}</div>
                        <div className="text-sm text-gray-600">Countries</div>
                      </div>
                    </div>

                    <div className="mt-6 text-sm text-gray-600">
                      <div className="flex items-center gap-2 mb-2">
                        <MapPin className="w-4 h-4" />
                        <span><strong>Headquarters:</strong> {companyFacts.headquarters}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4" />
                        <span><strong>Founded:</strong> {companyFacts.foundedDate}</span>
                      </div>
                    </div>
                  </Card>

                  {/* Milestones */}
                  {companyFacts.milestones.length > 0 && (
                    <Card className="p-8">
                      <h3 className="text-2xl mb-6">Key Milestones</h3>
                      <div className="space-y-4">
                        {companyFacts.milestones.map((milestone, index) => (
                          <div key={index} className="flex gap-4 pb-4 border-b border-gray-200 last:border-0">
                            <div className="flex-shrink-0 w-20 text-teal-600">{milestone.year}</div>
                            <div>
                              <h4 className="text-lg mb-1">{milestone.title}</h4>
                              <p className="text-gray-600">{milestone.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}

                  {/* Awards */}
                  {companyFacts.awards.length > 0 && (
                    <Card className="p-8">
                      <div className="flex items-center gap-3 mb-6">
                        <Award className="w-6 h-6 text-yellow-600" />
                        <h3 className="text-2xl">Awards & Recognition</h3>
                      </div>
                      <div className="grid md:grid-cols-2 gap-6">
                        {companyFacts.awards.map((award, index) => (
                          <div key={index} className="p-4 bg-yellow-50 rounded-xl">
                            <div className="text-yellow-600 mb-2">{award.year}</div>
                            <h4 className="text-lg mb-1">{award.title}</h4>
                            <div className="text-sm text-gray-600 mb-2">{award.organization}</div>
                            {award.description && (
                              <p className="text-sm text-gray-700">{award.description}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}
                </div>
              )}
            </TabsContent>

            {/* Media Kit Tab */}
            <TabsContent value="media-kit" id="media-kit">
              <Card className="p-8 border-0 shadow-sm">
                <h3 className="text-2xl mb-4">Brand Assets & Resources</h3>
                <p className="text-gray-600 mb-8 leading-relaxed">
                  Download our logos, product screenshots, and other media assets for use in your publications.
                </p>

                {mediaKit.length > 0 ? (
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {mediaKit.map((asset) => (
                      <Card key={asset.id} className="p-0 overflow-hidden hover:shadow-lg transition-all duration-300 border-0 bg-white group">
                        <div className="p-5 bg-gradient-to-br from-gray-50 to-white border-b border-gray-100">
                          <div className="flex items-start justify-between mb-3">
                            <Badge className="bg-teal-100 text-teal-700 border-0">{asset.type}</Badge>
                            {asset.fileSize && (
                              <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">{asset.fileSize}</span>
                            )}
                          </div>
                          <div className="w-full h-24 bg-white rounded-lg shadow-sm flex items-center justify-center mb-3">
                            <Download className="w-8 h-8 text-gray-300 group-hover:text-teal-600 transition-colors" />
                          </div>
                        </div>
                        <div className="p-5">
                          <h4 className="mb-2 group-hover:text-teal-600 transition-colors">{asset.name}</h4>
                          <p className="text-sm text-gray-600 mb-4 line-clamp-2">{asset.description}</p>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="w-full text-teal-600 border-teal-600 hover:bg-teal-600 hover:text-white transition-all"
                            onClick={() => window.open(asset.url, '_blank')}
                          >
                            <Download className="w-3 h-3 mr-2" />
                            Download Asset
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 bg-gray-50 rounded-xl">
                    <Download className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500">Media kit assets coming soon</p>
                  </div>
                )}
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </section>

      {/* Press Contact Section */}
      <section id="press-contact" className="py-16 bg-gray-50">
        <div className="max-w-3xl mx-auto px-6 lg:px-8 text-center">
          <Mail className="w-12 h-12 text-teal-600 mx-auto mb-4" />
          <h2 className="text-3xl mb-4">Press Inquiries</h2>
          <p className="text-gray-600 mb-6">
            For press inquiries, interview requests, or additional information, please contact our media relations team.
          </p>
          <div className="space-y-2 text-gray-700">
            <div><strong>Email:</strong> press@mediloop.com</div>
            <div><strong>Phone:</strong> +352 123 456 789</div>
          </div>
          <Button className="bg-teal-600 hover:bg-teal-700 text-white mt-6" onClick={() => setShowContactForm(true)}>
            <Mail className="w-4 h-4 mr-2" />
            Contact Press Team
          </Button>
        </div>
      </section>

      {/* Contact Form Dialog */}
      <Dialog open={showContactForm} onOpenChange={setShowContactForm}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl flex items-center gap-2">
              <Mail className="w-6 h-6 text-teal-600" />
              Contact Press Team
            </DialogTitle>
            <DialogDescription>
              Fill out the form below and we'll get back to you as soon as possible.
            </DialogDescription>
          </DialogHeader>
          
          <form onSubmit={handleSubmitContactForm} className="space-y-5 mt-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name *</Label>
                <Input
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleFormChange}
                  required
                  placeholder="John Doe"
                  className="rounded-lg"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="email">Email Address *</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleFormChange}
                  required
                  placeholder="john@example.com"
                  className="rounded-lg"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="organization">Organization *</Label>
                <Input
                  id="organization"
                  name="organization"
                  value={formData.organization}
                  onChange={handleFormChange}
                  required
                  placeholder="News Organization"
                  className="rounded-lg"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={handleFormChange}
                  placeholder="+352 123 456 789"
                  className="rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="subject">Subject *</Label>
              <Input
                id="subject"
                name="subject"
                value={formData.subject}
                onChange={handleFormChange}
                required
                placeholder="Interview Request / Press Release Inquiry / etc."
                className="rounded-lg"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="message">Message *</Label>
              <Textarea
                id="message"
                name="message"
                value={formData.message}
                onChange={handleFormChange}
                required
                placeholder="Please provide details about your inquiry..."
                className="rounded-lg min-h-[150px]"
              />
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowContactForm(false)}
                className="flex-1 rounded-lg"
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-lg"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Sending...
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4 mr-2" />
                    Send Message
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}