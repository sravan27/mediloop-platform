import { useState, useEffect } from "react";
import { Plus, Edit, Trash2, ExternalLink, Save, X } from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { toast } from "sonner";
import { projectId, publicAnonKey } from "../../utils/supabase/client";
import { useAuth } from "../AuthContext";

interface PressArticle {
  id?: string;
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
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  publishDate: string;
  category: "product" | "partnership" | "funding" | "milestone" | "expansion";
  featured: boolean;
}

interface MediaKitAsset {
  id?: string;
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

export function PressAdmin() {
  const { user } = useAuth();
  const [pressArticles, setPressArticles] = useState<PressArticle[]>([]);
  const [pressReleases, setPressReleases] = useState<PressRelease[]>([]);
  const [mediaKit, setMediaKit] = useState<MediaKitAsset[]>([]);
  const [companyFacts, setCompanyFacts] = useState<CompanyFacts | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Dialog states
  const [articleDialogOpen, setArticleDialogOpen] = useState(false);
  const [releaseDialogOpen, setReleaseDialogOpen] = useState(false);
  const [assetDialogOpen, setAssetDialogOpen] = useState(false);
  const [factsDialogOpen, setFactsDialogOpen] = useState(false);
  
  // Edit states
  const [editingArticle, setEditingArticle] = useState<PressArticle | null>(null);
  const [editingRelease, setEditingRelease] = useState<PressRelease | null>(null);
  const [editingAsset, setEditingAsset] = useState<MediaKitAsset | null>(null);

  // Form states
  const [articleForm, setArticleForm] = useState<PressArticle>({
    publicationName: "",
    title: "",
    externalUrl: "",
    excerpt: "",
    publishDate: new Date().toISOString().split('T')[0],
    category: "feature",
    tags: [],
    featured: false,
  });

  const [releaseForm, setReleaseForm] = useState<PressRelease>({
    title: "",
    slug: "",
    excerpt: "",
    content: "",
    publishDate: new Date().toISOString().split('T')[0],
    category: "product",
    featured: false,
  });

  const [assetForm, setAssetForm] = useState<MediaKitAsset>({
    name: "",
    description: "",
    type: "logo",
    url: "",
  });

  useEffect(() => {
    const abortController = new AbortController();
    
    fetchPressData(abortController.signal);
    
    return () => {
      abortController.abort();
    };
  }, []);

  const getAuthHeader = () => {
    // Get access token from localStorage or auth context
    const session = localStorage.getItem('supabase.auth.token');
    if (session) {
      try {
        const parsed = JSON.parse(session);
        return { "Authorization": `Bearer ${parsed.access_token}` };
      } catch (e) {
        console.error('Error parsing session:', e);
      }
    }
    return { "Authorization": `Bearer ${publicAnonKey}` };
  };

  const fetchPressData = async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      
      const headers = { "Authorization": `Bearer ${publicAnonKey}` };

      const [articlesRes, releasesRes, mediaKitRes, factsRes] = await Promise.all([
        fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/articles`, { headers, signal }),
        fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/releases`, { headers, signal }),
        fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/media-kit`, { headers, signal }),
        fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/company-facts`, { headers, signal }),
      ]);

      if (signal?.aborted) return;

      const [articlesData, releasesData, mediaKitData, factsData] = await Promise.all([
        articlesRes.json(),
        releasesRes.json(),
        mediaKitRes.json(),
        factsRes.json(),
      ]);

      if (signal?.aborted) return;

      setPressArticles(articlesData.articles || []);
      setPressReleases(releasesData.releases || []);
      setMediaKit(mediaKitData.assets || []);
      setCompanyFacts(factsData.facts);

    } catch (error: any) {
      if (error.name === 'AbortError') {
        return;
      }
      console.error("Error fetching press data:", error);
      toast.error("Failed to load press data");
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  // Press Article CRUD
  const handleSaveArticle = async () => {
    try {
      const url = editingArticle
        ? `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/articles/${editingArticle.id}`
        : `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/articles`;
      
      const method = editingArticle ? "PUT" : "POST";
      
      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeader(),
        },
        body: JSON.stringify(articleForm),
      });

      if (!response.ok) {
        throw new Error("Failed to save press article");
      }

      toast.success(editingArticle ? "Press article updated" : "Press article created");
      setArticleDialogOpen(false);
      setEditingArticle(null);
      fetchPressData();
      resetArticleForm();
    } catch (error) {
      console.error("Error saving press article:", error);
      toast.error("Failed to save press article");
    }
  };

  const handleDeleteArticle = async (id: string) => {
    if (!confirm("Are you sure you want to delete this press article?")) return;

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/articles/${id}`,
        {
          method: "DELETE",
          headers: getAuthHeader(),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to delete press article");
      }

      toast.success("Press article deleted");
      fetchPressData();
    } catch (error) {
      console.error("Error deleting press article:", error);
      toast.error("Failed to delete press article");
    }
  };

  // Press Release CRUD
  const handleSaveRelease = async () => {
    try {
      const url = editingRelease
        ? `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/releases/${editingRelease.id}`
        : `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/releases`;
      
      const method = editingRelease ? "PUT" : "POST";
      
      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeader(),
        },
        body: JSON.stringify(releaseForm),
      });

      if (!response.ok) {
        throw new Error("Failed to save press release");
      }

      toast.success(editingRelease ? "Press release updated" : "Press release created");
      setReleaseDialogOpen(false);
      setEditingRelease(null);
      fetchPressData();
      resetReleaseForm();
    } catch (error) {
      console.error("Error saving press release:", error);
      toast.error("Failed to save press release");
    }
  };

  const handleDeleteRelease = async (id: string) => {
    if (!confirm("Are you sure you want to delete this press release?")) return;

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/releases/${id}`,
        {
          method: "DELETE",
          headers: getAuthHeader(),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to delete press release");
      }

      toast.success("Press release deleted");
      fetchPressData();
    } catch (error) {
      console.error("Error deleting press release:", error);
      toast.error("Failed to delete press release");
    }
  };

  // Media Kit Asset CRUD
  const handleSaveAsset = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/media-kit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeader(),
          },
          body: JSON.stringify(assetForm),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to save media kit asset");
      }

      toast.success("Media kit asset added");
      setAssetDialogOpen(false);
      fetchPressData();
      resetAssetForm();
    } catch (error) {
      console.error("Error saving media kit asset:", error);
      toast.error("Failed to save media kit asset");
    }
  };

  const handleDeleteAsset = async (id: string) => {
    if (!confirm("Are you sure you want to delete this media kit asset?")) return;

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/media-kit/${id}`,
        {
          method: "DELETE",
          headers: getAuthHeader(),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to delete media kit asset");
      }

      toast.success("Media kit asset deleted");
      fetchPressData();
    } catch (error) {
      console.error("Error deleting media kit asset:", error);
      toast.error("Failed to delete media kit asset");
    }
  };

  // Company Facts
  const handleSaveFacts = async () => {
    if (!companyFacts) return;

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/company-facts`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeader(),
          },
          body: JSON.stringify(companyFacts),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to save company facts");
      }

      toast.success("Company facts updated");
      setFactsDialogOpen(false);
      fetchPressData();
    } catch (error) {
      console.error("Error saving company facts:", error);
      toast.error("Failed to save company facts");
    }
  };

  const resetArticleForm = () => {
    setArticleForm({
      publicationName: "",
      title: "",
      externalUrl: "",
      excerpt: "",
      publishDate: new Date().toISOString().split('T')[0],
      category: "feature",
      tags: [],
      featured: false,
    });
  };

  const resetReleaseForm = () => {
    setReleaseForm({
      title: "",
      slug: "",
      excerpt: "",
      content: "",
      publishDate: new Date().toISOString().split('T')[0],
      category: "product",
      featured: false,
    });
  };

  const resetAssetForm = () => {
    setAssetForm({
      name: "",
      description: "",
      type: "logo",
      url: "",
    });
  };

  const openEditArticle = (article: PressArticle) => {
    setEditingArticle(article);
    setArticleForm(article);
    setArticleDialogOpen(true);
  };

  const openEditRelease = (release: PressRelease) => {
    setEditingRelease(release);
    setReleaseForm(release);
    setReleaseDialogOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading press admin...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl text-gray-900 mb-2">Press & Media Management</h1>
          <p className="text-gray-600">Manage press articles, releases, media kit, and company facts</p>
        </div>

        <Tabs defaultValue="articles" className="w-full">
          <TabsList className="grid w-full grid-cols-4 mb-8">
            <TabsTrigger value="articles">Press Articles ({pressArticles.length})</TabsTrigger>
            <TabsTrigger value="releases">Press Releases ({pressReleases.length})</TabsTrigger>
            <TabsTrigger value="media-kit">Media Kit ({mediaKit.length})</TabsTrigger>
            <TabsTrigger value="facts">Company Facts</TabsTrigger>
          </TabsList>

          {/* Press Articles Tab */}
          <TabsContent value="articles">
            <div className="mb-4 flex gap-2">
              <Button 
                onClick={() => {
                  resetArticleForm();
                  setEditingArticle(null);
                  setArticleDialogOpen(true);
                }}
                className="bg-teal-600 hover:bg-teal-700 text-white"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Press Article
              </Button>
              <Button 
                onClick={async () => {
                  if (!confirm("This will reset all press articles to the default sample articles. Continue?")) return;
                  try {
                    const response = await fetch(
                      `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/press/articles/reset`,
                      {
                        method: "POST",
                        headers: getAuthHeader(),
                      }
                    );
                    if (response.ok) {
                      await fetchPressData();
                      toast.success("Press articles reset successfully!");
                    } else {
                      const error = await response.json();
                      toast.error(`Failed to reset: ${error.error}`);
                    }
                  } catch (error) {
                    console.error("Error resetting press articles:", error);
                    toast.error("Failed to reset press articles");
                  }
                }}
                variant="outline"
                className="text-orange-600 border-orange-600 hover:bg-orange-50"
              >
                Reset to Default Articles
              </Button>
            </div>

            <div className="space-y-4">
              {pressArticles.map((article) => (
                <Card key={article.id} className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="outline">{article.category}</Badge>
                        {article.featured && <Badge className="bg-yellow-100 text-yellow-700">Featured</Badge>}
                      </div>
                      <h3 className="text-xl mb-2">{article.title}</h3>
                      <p className="text-sm text-gray-500 mb-2">{article.publicationName} • {new Date(article.publishDate).toLocaleDateString()}</p>
                      <p className="text-gray-600 mb-3">{article.excerpt}</p>
                      <a href={article.externalUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-teal-600 hover:text-teal-700 flex items-center gap-1">
                        View Article <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex gap-2 ml-4">
                      <Button variant="outline" size="sm" onClick={() => openEditArticle(article)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => article.id && handleDeleteArticle(article.id)}>
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Press Releases Tab */}
          <TabsContent value="releases">
            <div className="mb-4">
              <Button 
                onClick={() => {
                  resetReleaseForm();
                  setEditingRelease(null);
                  setReleaseDialogOpen(true);
                }}
                className="bg-teal-600 hover:bg-teal-700 text-white"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Press Release
              </Button>
            </div>

            <div className="space-y-4">
              {pressReleases.map((release) => (
                <Card key={release.id} className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="outline">{release.category}</Badge>
                        {release.featured && <Badge className="bg-yellow-100 text-yellow-700">Featured</Badge>}
                      </div>
                      <h3 className="text-xl mb-2">{release.title}</h3>
                      <p className="text-sm text-gray-500 mb-2">{new Date(release.publishDate).toLocaleDateString()}</p>
                      <p className="text-gray-600">{release.excerpt}</p>
                    </div>
                    <div className="flex gap-2 ml-4">
                      <Button variant="outline" size="sm" onClick={() => openEditRelease(release)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => release.id && handleDeleteRelease(release.id)}>
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Media Kit Tab */}
          <TabsContent value="media-kit">
            <div className="mb-4">
              <Button 
                onClick={() => {
                  resetAssetForm();
                  setAssetDialogOpen(true);
                }}
                className="bg-teal-600 hover:bg-teal-700 text-white"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Media Asset
              </Button>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {mediaKit.map((asset) => (
                <Card key={asset.id} className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <Badge variant="outline" className="mb-2">{asset.type}</Badge>
                      <h4 className="mb-1">{asset.name}</h4>
                      <p className="text-sm text-gray-600">{asset.description}</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => asset.id && handleDeleteAsset(asset.id)}>
                      <Trash2 className="w-4 h-4 text-red-600" />
                    </Button>
                  </div>
                  {asset.fileSize && <div className="text-xs text-gray-500">{asset.fileSize}</div>}
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Company Facts Tab */}
          <TabsContent value="facts">
            <div className="mb-4">
              <Button 
                onClick={() => setFactsDialogOpen(true)}
                className="bg-teal-600 hover:bg-teal-700 text-white"
              >
                <Edit className="w-4 h-4 mr-2" />
                Edit Company Facts
              </Button>
            </div>

            {companyFacts && (
              <Card className="p-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-xl mb-2">Company Overview</h3>
                    <p className="text-gray-700">{companyFacts.boilerplate}</p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <div className="text-sm text-gray-500">Founded</div>
                      <div>{companyFacts.foundedDate}</div>
                    </div>
                    <div>
                      <div className="text-sm text-gray-500">Headquarters</div>
                      <div>{companyFacts.headquarters}</div>
                    </div>
                    <div>
                      <div className="text-sm text-gray-500">Users</div>
                      <div>{companyFacts.numberOfUsers}</div>
                    </div>
                    <div>
                      <div className="text-sm text-gray-500">Providers</div>
                      <div>{companyFacts.numberOfProviders}</div>
                    </div>
                  </div>

                  <div>
                    <h4 className="mb-2">Milestones</h4>
                    <div className="space-y-2">
                      {companyFacts.milestones.map((milestone, index) => (
                        <div key={index} className="text-sm">
                          <strong>{milestone.year}:</strong> {milestone.title}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="mb-2">Awards</h4>
                    <div className="space-y-2">
                      {companyFacts.awards.map((award, index) => (
                        <div key={index} className="text-sm">
                          <strong>{award.year}:</strong> {award.title} - {award.organization}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Press Article Dialog */}
      <Dialog open={articleDialogOpen} onOpenChange={setArticleDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingArticle ? "Edit Press Article" : "Add Press Article"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Publication Name *</Label>
              <Input 
                value={articleForm.publicationName}
                onChange={(e) => setArticleForm({...articleForm, publicationName: e.target.value})}
                placeholder="e.g., TechCrunch"
              />
            </div>
            
            <div>
              <Label>Publication Logo URL</Label>
              <Input 
                value={articleForm.publicationLogo || ""}
                onChange={(e) => setArticleForm({...articleForm, publicationLogo: e.target.value})}
                placeholder="https://..."
              />
            </div>

            <div>
              <Label>Article Title *</Label>
              <Input 
                value={articleForm.title}
                onChange={(e) => setArticleForm({...articleForm, title: e.target.value})}
                placeholder="Article headline"
              />
            </div>

            <div>
              <Label>External URL *</Label>
              <Input 
                value={articleForm.externalUrl}
                onChange={(e) => setArticleForm({...articleForm, externalUrl: e.target.value})}
                placeholder="https://..."
              />
            </div>

            <div>
              <Label>Excerpt *</Label>
              <Textarea 
                value={articleForm.excerpt}
                onChange={(e) => setArticleForm({...articleForm, excerpt: e.target.value})}
                placeholder="Brief summary of the article"
                rows={3}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Publish Date *</Label>
                <Input 
                  type="date"
                  value={articleForm.publishDate}
                  onChange={(e) => setArticleForm({...articleForm, publishDate: e.target.value})}
                />
              </div>

              <div>
                <Label>Category *</Label>
                <Select value={articleForm.category} onValueChange={(value: any) => setArticleForm({...articleForm, category: value})}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="award">Award</SelectItem>
                    <SelectItem value="feature">Feature</SelectItem>
                    <SelectItem value="partnership">Partnership</SelectItem>
                    <SelectItem value="funding">Funding</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label>Tags (comma-separated)</Label>
              <Input 
                value={articleForm.tags.join(", ")}
                onChange={(e) => setArticleForm({...articleForm, tags: e.target.value.split(",").map(t => t.trim())})}
                placeholder="healthcare, innovation, Luxembourg"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="featured-article"
                checked={articleForm.featured}
                onChange={(e) => setArticleForm({...articleForm, featured: e.target.checked})}
                className="rounded"
              />
              <Label htmlFor="featured-article" className="cursor-pointer">Featured Article</Label>
            </div>

            <div className="flex gap-2 justify-end pt-4">
              <Button variant="outline" onClick={() => setArticleDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveArticle} className="bg-teal-600 hover:bg-teal-700">
                <Save className="w-4 h-4 mr-2" />
                Save Article
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Press Release Dialog */}
      <Dialog open={releaseDialogOpen} onOpenChange={setReleaseDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingRelease ? "Edit Press Release" : "Add Press Release"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Title *</Label>
              <Input 
                value={releaseForm.title}
                onChange={(e) => setReleaseForm({...releaseForm, title: e.target.value})}
                placeholder="Press release title"
              />
            </div>

            <div>
              <Label>Slug *</Label>
              <Input 
                value={releaseForm.slug}
                onChange={(e) => setReleaseForm({...releaseForm, slug: e.target.value})}
                placeholder="url-friendly-slug"
              />
            </div>

            <div>
              <Label>Excerpt *</Label>
              <Textarea 
                value={releaseForm.excerpt}
                onChange={(e) => setReleaseForm({...releaseForm, excerpt: e.target.value})}
                placeholder="Brief summary"
                rows={3}
              />
            </div>

            <div>
              <Label>Full Content *</Label>
              <Textarea 
                value={releaseForm.content}
                onChange={(e) => setReleaseForm({...releaseForm, content: e.target.value})}
                placeholder="Full press release content"
                rows={6}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Publish Date *</Label>
                <Input 
                  type="date"
                  value={releaseForm.publishDate}
                  onChange={(e) => setReleaseForm({...releaseForm, publishDate: e.target.value})}
                />
              </div>

              <div>
                <Label>Category *</Label>
                <Select value={releaseForm.category} onValueChange={(value: any) => setReleaseForm({...releaseForm, category: value})}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="product">Product</SelectItem>
                    <SelectItem value="partnership">Partnership</SelectItem>
                    <SelectItem value="funding">Funding</SelectItem>
                    <SelectItem value="milestone">Milestone</SelectItem>
                    <SelectItem value="expansion">Expansion</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="featured-release"
                checked={releaseForm.featured}
                onChange={(e) => setReleaseForm({...releaseForm, featured: e.target.checked})}
                className="rounded"
              />
              <Label htmlFor="featured-release" className="cursor-pointer">Featured Release</Label>
            </div>

            <div className="flex gap-2 justify-end pt-4">
              <Button variant="outline" onClick={() => setReleaseDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveRelease} className="bg-teal-600 hover:bg-teal-700">
                <Save className="w-4 h-4 mr-2" />
                Save Release
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Media Asset Dialog */}
      <Dialog open={assetDialogOpen} onOpenChange={setAssetDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Media Kit Asset</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Asset Name *</Label>
              <Input 
                value={assetForm.name}
                onChange={(e) => setAssetForm({...assetForm, name: e.target.value})}
                placeholder="e.g., Mediloop Logo - Full Color"
              />
            </div>

            <div>
              <Label>Description *</Label>
              <Textarea 
                value={assetForm.description}
                onChange={(e) => setAssetForm({...assetForm, description: e.target.value})}
                placeholder="Brief description of the asset"
                rows={2}
              />
            </div>

            <div>
              <Label>Type *</Label>
              <Select value={assetForm.type} onValueChange={(value: any) => setAssetForm({...assetForm, type: value})}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="logo">Logo</SelectItem>
                  <SelectItem value="screenshot">Screenshot</SelectItem>
                  <SelectItem value="headshot">Headshot</SelectItem>
                  <SelectItem value="document">Document</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>URL *</Label>
              <Input 
                value={assetForm.url}
                onChange={(e) => setAssetForm({...assetForm, url: e.target.value})}
                placeholder="https://..."
              />
            </div>

            <div>
              <Label>File Size (optional)</Label>
              <Input 
                value={assetForm.fileSize || ""}
                onChange={(e) => setAssetForm({...assetForm, fileSize: e.target.value})}
                placeholder="e.g., 2.5 MB"
              />
            </div>

            <div className="flex gap-2 justify-end pt-4">
              <Button variant="outline" onClick={() => setAssetDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveAsset} className="bg-teal-600 hover:bg-teal-700">
                <Save className="w-4 h-4 mr-2" />
                Save Asset
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Company Facts Dialog - Simplified for brevity */}
      <Dialog open={factsDialogOpen} onOpenChange={setFactsDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Company Facts</DialogTitle>
          </DialogHeader>
          {companyFacts && (
            <div className="space-y-4">
              <div>
                <Label>Boilerplate *</Label>
                <Textarea 
                  value={companyFacts.boilerplate}
                  onChange={(e) => setCompanyFacts({...companyFacts, boilerplate: e.target.value})}
                  rows={4}
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Founded Date</Label>
                  <Input 
                    value={companyFacts.foundedDate}
                    onChange={(e) => setCompanyFacts({...companyFacts, foundedDate: e.target.value})}
                  />
                </div>
                <div>
                  <Label>Headquarters</Label>
                  <Input 
                    value={companyFacts.headquarters}
                    onChange={(e) => setCompanyFacts({...companyFacts, headquarters: e.target.value})}
                  />
                </div>
                <div>
                  <Label>Number of Users</Label>
                  <Input 
                    value={companyFacts.numberOfUsers}
                    onChange={(e) => setCompanyFacts({...companyFacts, numberOfUsers: e.target.value})}
                  />
                </div>
                <div>
                  <Label>Number of Providers</Label>
                  <Input 
                    value={companyFacts.numberOfProviders}
                    onChange={(e) => setCompanyFacts({...companyFacts, numberOfProviders: e.target.value})}
                  />
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-4">
                <Button variant="outline" onClick={() => setFactsDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSaveFacts} className="bg-teal-600 hover:bg-teal-700">
                  <Save className="w-4 h-4 mr-2" />
                  Save Facts
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PressAdmin;