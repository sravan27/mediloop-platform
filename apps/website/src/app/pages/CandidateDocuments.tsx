import { RecruitmentHeader } from "../components/RecruitmentHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { 
  FileText, 
  Upload,
  Download,
  Eye,
  Trash2,
  Calendar,
  CheckCircle2,
  AlertCircle,
  File,
  Image as ImageIcon,
  FileCheck
} from "lucide-react";
import { useEffect, useState } from "react";
import { Input } from "../components/ui/input";
import { useRecruitmentAPI } from "../hooks/useRecruitmentAPI";
import { toast } from "sonner";

export function CandidateDocuments() {
  const { user, isAuthenticated } = useAuth();
  const api = useRecruitmentAPI();
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }

    // Fetch documents
    const fetchData = async () => {
      try {
        setLoading(true);
        const data = await api.fetchDocuments();
        setDocuments(data);
      } catch (error) {
        console.error('Error fetching documents:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [isAuthenticated]);

  if (!isAuthenticated || !user) {
    return null;
  }

  const requiredDocuments = [
    {
      id: 1,
      name: "Resume/CV",
      required: true,
      uploaded: documents.some(d => d.type === "Resume"),
      description: "Your most recent resume or CV"
    },
    {
      id: 2,
      name: "Cover Letter",
      required: false,
      uploaded: documents.some(d => d.type === "Cover Letter"),
      description: "Optional but recommended for better chances"
    },
    {
      id: 3,
      name: "Portfolio",
      required: false,
      uploaded: documents.some(d => d.type === "Portfolio"),
      description: "Showcase your work (recommended for design/creative roles)"
    },
  ];

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      const newFiles = Array.from(files);
      setUploadedFiles([...uploadedFiles, ...newFiles]);
      console.log("Files to upload:", newFiles);
      // In production, upload to Supabase Storage here
    }
  };

  const getFileIcon = (type: string) => {
    if (type.includes("pdf") || type === "Resume" || type === "Cover Letter" || type === "Certificate" || type === "Transcript") {
      return <FileText className="w-5 h-5 text-red-500" />;
    } else if (type.includes("image") || type === "Portfolio") {
      return <ImageIcon className="w-5 h-5 text-blue-500" />;
    } else {
      return <File className="w-5 h-5 text-gray-500" />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-teal-50">
      <RecruitmentHeader />
      
      <main className="max-w-7xl mx-auto px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl text-gray-900 mb-2">
            My Documents
          </h1>
          <p className="text-gray-600">
            Manage your resumes, cover letters, and other application materials
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Upload & Required Docs */}
          <div className="lg:col-span-1 space-y-6">
            {/* Upload Card */}
            <Card className="p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Upload Documents</h2>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-teal-400 hover:bg-teal-50 transition-all cursor-pointer">
                <label htmlFor="file-upload" className="cursor-pointer">
                  <Upload className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                  <p className="font-medium text-gray-900 mb-1">Upload files</p>
                  <p className="text-sm text-gray-500 mb-3">Drag and drop or click to browse</p>
                  <p className="text-xs text-gray-400">PDF, DOC, DOCX, or images up to 10MB</p>
                  <Input
                    id="file-upload"
                    type="file"
                    className="hidden"
                    multiple
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
              <Button className="w-full mt-4 bg-teal-600 hover:bg-teal-700 text-white">
                <Upload className="w-4 h-4 mr-2" />
                Choose Files
              </Button>
            </Card>

            {/* Required Documents */}
            <Card className="p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Document Checklist</h2>
              <div className="space-y-3">
                {requiredDocuments.map((doc) => (
                  <div key={doc.id} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200">
                    {doc.uploaded ? (
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900 text-sm">{doc.name}</span>
                        {doc.required && (
                          <Badge className="bg-red-100 text-red-700 text-xs">Required</Badge>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{doc.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Storage Info */}
            <Card className="p-6">
              <h3 className="font-semibold text-gray-900 mb-3">Storage</h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Used</span>
                  <span className="font-medium text-gray-900">5.1 MB</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-teal-600 h-2 rounded-full" style={{ width: '25%' }}></div>
                </div>
                <p className="text-xs text-gray-500">20 MB available</p>
              </div>
            </Card>
          </div>

          {/* Right Column - Documents List */}
          <div className="lg:col-span-2">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl text-gray-900">My Documents ({documents.length})</h2>
                <Button variant="outline" size="sm">
                  <Download className="w-4 h-4 mr-2" />
                  Download All
                </Button>
              </div>

              <div className="space-y-3">
                {documents.map((doc) => (
                  <div key={doc.id} className="border border-gray-200 rounded-lg p-4 hover:border-teal-300 hover:bg-teal-50/50 transition-all">
                    <div className="flex items-start gap-4">
                      {/* File Icon */}
                      <div className="flex-shrink-0 w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center">
                        {getFileIcon(doc.type)}
                      </div>

                      {/* File Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-4 mb-2">
                          <div className="flex-1 min-w-0">
                            <h3 className="font-medium text-gray-900 truncate">{doc.name}</h3>
                            <div className="flex items-center gap-3 text-sm text-gray-500 mt-1">
                              <span>{doc.type}</span>
                              <span>•</span>
                              <span>{doc.size}</span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {new Date(doc.uploadedDate).toLocaleDateString('en-US', { 
                                  month: 'short', 
                                  day: 'numeric', 
                                  year: 'numeric' 
                                })}
                              </span>
                            </div>
                          </div>
                          <Badge className="bg-green-100 text-green-700 border-green-200 flex-shrink-0">
                            Active
                          </Badge>
                        </div>

                        {/* Applications Using This Document */}
                        {doc.applications.length > 0 && (
                          <div className="mt-3 p-2 bg-blue-50 rounded border border-blue-100">
                            <p className="text-xs text-blue-900 font-medium mb-1">Used in {doc.applications.length} application{doc.applications.length > 1 ? 's' : ''}:</p>
                            <div className="flex flex-wrap gap-1">
                              {doc.applications.map((app, index) => (
                                <Badge key={index} className="bg-blue-100 text-blue-700 text-xs">
                                  {app}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 mt-4 pt-4 border-t border-gray-200">
                      <Button variant="outline" size="sm">
                        <Eye className="w-3 h-3 mr-1" />
                        Preview
                      </Button>
                      <Button variant="outline" size="sm">
                        <Download className="w-3 h-3 mr-1" />
                        Download
                      </Button>
                      <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50">
                        <Trash2 className="w-3 h-3 mr-1" />
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Help Section */}
            <Card className="p-6 mt-6 border-blue-200 bg-blue-50">
              <div className="flex items-start gap-3">
                <FileCheck className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-blue-900 mb-2">Document Tips</h3>
                  <ul className="space-y-1 text-sm text-blue-800">
                    <li>• Keep your resume updated and tailored to each role</li>
                    <li>• Use PDF format for best compatibility</li>
                    <li>• Include relevant certifications and portfolios</li>
                    <li>• Review documents before each application</li>
                  </ul>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default CandidateDocuments;