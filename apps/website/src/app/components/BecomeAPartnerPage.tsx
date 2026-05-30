import { ArrowRight, TrendingUp, Users, DollarSign, Handshake, Store, Smartphone, Heart, Package, BarChart3, Globe, Zap, CheckCircle, Code, ShoppingCart, LogIn } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { useLanguage } from "../contexts/LanguageContext";
import { buildSupplierPortalLoginUrl } from "../../lib/navigation/providerNav";
import {
  getDashboardBaseUrl,
  getDevelopersSupplierApiDocsUrl,
} from "../../lib/publicAppUrls";

export function BecomeAPartnerPage() {
  const { t } = useLanguage();
  const supplierLoginUrl = buildSupplierPortalLoginUrl(getDashboardBaseUrl());
  const apiDocsUrl = getDevelopersSupplierApiDocsUrl();
  
  const partnerTypes = [
    {
      icon: <Store className="w-8 h-8" />,
      title: t('becomePartnerPage.type1Title'),
      description: t('becomePartnerPage.type1Desc')
    },
    {
      icon: <Smartphone className="w-8 h-8" />,
      title: t('becomePartnerPage.type2Title'),
      description: t('becomePartnerPage.type2Desc')
    },
    {
      icon: <Heart className="w-8 h-8" />,
      title: t('becomePartnerPage.type3Title'),
      description: t('becomePartnerPage.type3Desc')
    }
  ];

  const partnerBenefits = [
    {
      icon: <TrendingUp className="w-6 h-6" />,
      title: t('becomePartnerPage.benefit1Title'),
      description: t('becomePartnerPage.benefit1Desc')
    },
    {
      icon: <Users className="w-6 h-6" />,
      title: t('becomePartnerPage.benefit2Title'),
      description: t('becomePartnerPage.benefit2Desc')
    },
    {
      icon: <BarChart3 className="w-6 h-6" />,
      title: t('becomePartnerPage.benefit3Title'),
      description: t('becomePartnerPage.benefit3Desc')
    },
    {
      icon: <Globe className="w-6 h-6" />,
      title: t('becomePartnerPage.benefit4Title'),
      description: t('becomePartnerPage.benefit4Desc')
    },
    {
      icon: <Package className="w-6 h-6" />,
      title: t('becomePartnerPage.benefit5Title'),
      description: t('becomePartnerPage.benefit5Desc')
    },
    {
      icon: <Zap className="w-6 h-6" />,
      title: t('becomePartnerPage.benefit6Title'),
      description: t('becomePartnerPage.benefit6Desc')
    }
  ];

  const apiFeatures = [
    t('becomePartnerPage.apiFeature1'),
    t('becomePartnerPage.apiFeature2'),
    t('becomePartnerPage.apiFeature3'),
    t('becomePartnerPage.apiFeature4'),
    t('becomePartnerPage.apiFeature5'),
    t('becomePartnerPage.apiFeature6'),
    t('becomePartnerPage.apiFeature7'),
    t('becomePartnerPage.apiFeature8')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-purple-50 via-pink-50 to-violet-50 py-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center max-w-4xl mx-auto space-y-8">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shadow-lg mb-4">
              <Handshake className="w-10 h-10" />
            </div>
            <h1 className="text-5xl text-gray-900">{t('becomePartnerPage.heroTitle')}</h1>
            <p className="text-xl text-gray-600">
              {t('becomePartnerPage.heroSubtitle')}
            </p>
            <div className="grid sm:grid-cols-2 gap-6 max-w-3xl mx-auto pt-8 text-left">
              <Card className="p-6 border-2 border-violet-200 bg-white/90 shadow-lg">
                <p className="text-sm font-semibold uppercase tracking-wide text-violet-600 mb-2">
                  {t('becomePartnerPage.existingPartnerLabel')}
                </p>
                <p className="text-gray-600 text-sm mb-4">
                  {t('becomePartnerPage.existingPartnerDesc')}
                </p>
                <Button
                  className="w-full bg-violet-600 hover:bg-violet-700 text-white"
                  onClick={() => {
                    window.location.href = supplierLoginUrl;
                  }}
                >
                  <LogIn className="w-4 h-4 mr-2" />
                  {t('becomePartnerPage.signInSupplierPortal')}
                </Button>
              </Card>
              <Card className="p-6 border-2 border-purple-200 bg-white/90 shadow-lg">
                <p className="text-sm font-semibold uppercase tracking-wide text-purple-600 mb-2">
                  {t('becomePartnerPage.newProviderLabel')}
                </p>
                <p className="text-gray-600 text-sm mb-4">
                  {t('becomePartnerPage.newProviderDesc')}
                </p>
                <Button
                  className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white"
                  onClick={() => {
                    window.location.href = "#/become-partner/apply";
                  }}
                >
                  {t('becomePartnerPage.applyPartnership')}
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Who Can Partner */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('becomePartnerPage.whoCanPartnerTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('becomePartnerPage.whoCanPartnerSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {partnerTypes.map((type, index) => (
              <Card key={index} className="p-8 text-center hover:shadow-xl transition-shadow border-2 border-gray-100 hover:border-purple-200">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-100 to-pink-100 text-purple-600 mb-4">
                  {type.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-3">{type.title}</h3>
                <p className="text-gray-600">{type.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Partnership Models */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">{t('becomePartnerPage.modelsTitle')}</h2>
            <p className="text-xl text-gray-600">
              {t('becomePartnerPage.modelsSubtitle')}
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 max-w-6xl mx-auto">
            {/* Commission-Based Partnership */}
            <Card className="bg-white rounded-3xl p-10 border-2 border-purple-200 shadow-xl hover:shadow-2xl transition-all">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-600 rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0">
                  <Store className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h3 className="text-3xl text-gray-900 leading-tight">{t('becomePartnerPage.commissionTitle')}</h3>
                  <p className="text-purple-600">{t('becomePartnerPage.commissionSubtitle')}</p>
                </div>
              </div>
              
              <p className="text-lg text-gray-600 mb-8 leading-relaxed">
                {t('becomePartnerPage.commissionDesc')}
              </p>

              <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-2xl p-6 mb-8">
                <h4 className="text-xl text-gray-900 mb-4">How It Works</h4>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-purple-500 text-white flex items-center justify-center flex-shrink-0 text-sm mt-0.5">1</div>
                    <p className="text-gray-700">Use our API to upload your product catalog with descriptions, images, and pricing</p>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-purple-500 text-white flex items-center justify-center flex-shrink-0 text-sm mt-0.5">2</div>
                    <p className="text-gray-700">We list your products on Mediloop's marketplace, visible to thousands of users</p>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-purple-500 text-white flex items-center justify-center flex-shrink-0 text-sm mt-0.5">3</div>
                    <p className="text-gray-700">When a customer orders, you fulfill the order and ship directly</p>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-purple-500 text-white flex items-center justify-center flex-shrink-0 text-sm mt-0.5">4</div>
                    <p className="text-gray-700">We collect payment and transfer your earnings minus our commission (5-15% based on volume)</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 mb-8">
                <h4 className="text-lg text-gray-900 mb-4">Key Features</h4>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-purple-600 flex-shrink-0" />
                  <span className="text-gray-700">5-15% commission per sale (volume-based tiers)</span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-purple-600 flex-shrink-0" />
                  <span className="text-gray-700">Complete product listing management via API</span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-purple-600 flex-shrink-0" />
                  <span className="text-gray-700">Real-time sales analytics and insights</span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-purple-600 flex-shrink-0" />
                  <span className="text-gray-700">Marketing and promotional support</span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-purple-600 flex-shrink-0" />
                  <span className="text-gray-700">Access to best seller data and trends</span>
                </div>
              </div>

              <div className="bg-gradient-to-r from-purple-100 to-pink-100 rounded-xl p-6">
                <div className="text-sm text-purple-700 mb-1">Best For</div>
                <div className="text-gray-900">Brands wanting to maintain direct customer relationships and manage their own inventory</div>
              </div>
            </Card>

            {/* Wholesale Partnership */}
            <Card className="bg-white rounded-3xl p-10 border-2 border-pink-200 shadow-xl hover:shadow-2xl transition-all">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-pink-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0">
                  <DollarSign className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h3 className="text-3xl text-gray-900 leading-tight">{t('becomePartnerPage.wholesaleTitle')}</h3>
                  <p className="text-pink-600">{t('becomePartnerPage.wholesaleSubtitle')}</p>
                </div>
              </div>
              
              <p className="text-lg text-gray-600 mb-8 leading-relaxed">
                {t('becomePartnerPage.wholesaleDesc')}
              </p>

              <div className="bg-gradient-to-br from-pink-50 to-purple-50 rounded-2xl p-6 mb-8">
                <h4 className="text-xl text-gray-900 mb-4">How It Works</h4>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-pink-500 text-white flex items-center justify-center flex-shrink-0 text-sm mt-0.5">1</div>
                    <p className="text-gray-700">Negotiate bulk purchase agreements for your products with guaranteed 30% margin</p>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-pink-500 text-white flex items-center justify-center flex-shrink-0 text-sm mt-0.5">2</div>
                    <p className="text-gray-700">Ship products to our warehouse - we manage all inventory and storage</p>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-pink-500 text-white flex items-center justify-center flex-shrink-0 text-sm mt-0.5">3</div>
                    <p className="text-gray-700">We sell, market, and deliver your products to customers</p>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-pink-500 text-white flex items-center justify-center flex-shrink-0 text-sm mt-0.5">4</div>
                    <p className="text-gray-700">Receive guaranteed payment on delivery with shared revenue on high performers</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 mb-8">
                <h4 className="text-lg text-gray-900 mb-4">Key Features</h4>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-pink-600 flex-shrink-0" />
                  <span className="text-gray-700">30% profit margin guaranteed on all sales</span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-pink-600 flex-shrink-0" />
                  <span className="text-gray-700">Bulk purchase agreements with predictable revenue</span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-pink-600 flex-shrink-0" />
                  <span className="text-gray-700">Shared revenue model for top-performing products</span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-pink-600 flex-shrink-0" />
                  <span className="text-gray-700">Maximum brand visibility and marketing push</span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-pink-600 flex-shrink-0" />
                  <span className="text-gray-700">No logistics or customer service overhead</span>
                </div>
              </div>

              <div className="bg-gradient-to-r from-pink-100 to-purple-100 rounded-xl p-6">
                <div className="text-sm text-pink-700 mb-1">Best For</div>
                <div className="text-gray-900">Manufacturers seeking volume sales without managing individual orders and logistics</div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* API Integration */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shadow-lg mb-6">
                <Code className="w-8 h-8" />
              </div>
              <h2 className="text-3xl text-gray-900 mb-6">{t('becomePartnerPage.apiTitle')}</h2>
              <p className="text-lg text-gray-600 mb-6">
                {t('becomePartnerPage.apiDesc')}
              </p>
              <div className="space-y-3">
                {apiFeatures.map((feature, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <CheckCircle className="w-5 h-5 text-purple-600 flex-shrink-0" />
                    <span className="text-gray-700">{feature}</span>
                  </div>
                ))}
              </div>
              <Button
                asChild
                className="mt-8 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-8 py-6 rounded-xl"
              >
                <a
                  href={apiDocsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="become-partner-api-docs-link"
                >
                  View API Documentation
                  <ArrowRight className="ml-2 w-5 h-5 inline" />
                </a>
              </Button>
            </div>
            <div className="relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl bg-gray-900 p-8">
                <div className="text-green-400 font-mono text-sm">
                  <div className="mb-2">{`{`}</div>
                  <div className="ml-4 mb-2">{`"product": {`}</div>
                  <div className="ml-8">{`"id": "prod_123",`}</div>
                  <div className="ml-8">{`"name": "Vitamin D3 5000 IU",`}</div>
                  <div className="ml-8">{`"category": "vitamins",`}</div>
                  <div className="ml-8">{`"price": 24.99,`}</div>
                  <div className="ml-8">{`"stock": 150,`}</div>
                  <div className="ml-8">{`"status": "active"`}</div>
                  <div className="ml-4 mb-2">{`},`}</div>
                  <div className="ml-4 mb-2">{`"analytics": {`}</div>
                  <div className="ml-8">{`"sales_7d": 23,`}</div>
                  <div className="ml-8">{`"trending": true`}</div>
                  <div className="ml-4 mb-2">{`}`}</div>
                  <div>{`}`}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Partner Benefits */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-pink-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('becomePartnerPage.benefitsTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('becomePartnerPage.benefitsSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {partnerBenefits.map((benefit, index) => (
              <Card key={index} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-purple-100 to-pink-100 text-purple-600 mb-4">
                  {benefit.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{benefit.title}</h3>
                <p className="text-gray-600">{benefit.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-purple-600 to-pink-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('becomePartnerPage.ctaTitle')}</h2>
            <p className="text-xl text-purple-100">
              {t('becomePartnerPage.ctaSubtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button
                className="bg-white text-purple-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => {
                  window.location.href = "#/become-partner/apply";
                }}
              >
                {t('becomePartnerPage.applyNow')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-purple-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
                onClick={() => {
                  window.location.href = supplierLoginUrl;
                }}
              >
                {t('becomePartnerPage.signInSupplierPortal')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}