import { Shield, Lock, Eye, FileText, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "./ui/button";
import { useLanguage } from "../contexts/LanguageContext";

export function PrivacyPolicyPage() {
  const { t } = useLanguage();
  
  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-teal-50 via-white to-blue-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="text-center space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-3xl mb-6">
              <Shield className="w-10 h-10 text-teal-600" />
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl text-gray-900">
              {t('privacyPolicy.title')}
            </h1>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              {t('privacyPolicy.description')}
            </p>
            <p className="text-sm text-gray-500">
              {t('privacyPolicy.lastUpdated')}: November 16, 2025
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="prose prose-lg max-w-none">
          {/* Introduction */}
          <section className="mb-12">
            <div className="bg-blue-50 border-l-4 border-blue-600 p-6 rounded-r-xl mb-8">
              <div className="flex gap-3">
                <AlertCircle className="w-6 h-6 text-blue-600 flex-shrink-0" />
                <div>
                  <h3 className="text-lg text-gray-900 mb-2">{t('privacyPolicy.trustTitle')}</h3>
                  <p className="text-gray-700 mb-0">
                    {t('privacyPolicy.trustDesc')}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 1. Information We Collect */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6 flex items-center gap-3">
              <FileText className="w-8 h-8 text-teal-600" />
              {t('privacyPolicy.section1Title')}
            </h2>
            
            <div className="space-y-6">
              <div>
                <h3 className="text-xl text-gray-900 mb-3">{t('privacyPolicy.personalInfoTitle')}</h3>
                <ul className="space-y-2 text-gray-700">
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.personalInfo1')}</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.personalInfo2')}</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.personalInfo3')}</span>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xl text-gray-900 mb-3">{t('privacyPolicy.healthInfoTitle')}</h3>
                <ul className="space-y-2 text-gray-700">
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.healthInfo1')}</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.healthInfo2')}</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.healthInfo3')}</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.healthInfo4')}</span>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xl text-gray-900 mb-3">{t('privacyPolicy.technicalInfoTitle')}</h3>
                <ul className="space-y-2 text-gray-700">
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.technicalInfo1')}</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.technicalInfo2')}</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>{t('privacyPolicy.technicalInfo3')}</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* 2. How We Use Your Information */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6 flex items-center gap-3">
              <Eye className="w-8 h-8 text-teal-600" />
              {t('privacyPolicy.section2Title')}
            </h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('privacyPolicy.section2Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.use1Title')}</strong> {t('privacyPolicy.use1Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.use2Title')}</strong> {t('privacyPolicy.use2Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.use3Title')}</strong> {t('privacyPolicy.use3Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.use4Title')}</strong> {t('privacyPolicy.use4Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.use5Title')}</strong> {t('privacyPolicy.use5Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.use6Title')}</strong> {t('privacyPolicy.use6Desc')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 3. Data Sharing and Disclosure */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('privacyPolicy.section3Title')}</h2>
            
            <div className="space-y-6 text-gray-700">
              <p>{t('privacyPolicy.section3Intro')}</p>

              <div>
                <h3 className="text-xl text-gray-900 mb-3">{t('privacyPolicy.share1Title')}</h3>
                <p>{t('privacyPolicy.share1Desc')}</p>
              </div>

              <div>
                <h3 className="text-xl text-gray-900 mb-3">{t('privacyPolicy.share2Title')}</h3>
                <p>{t('privacyPolicy.share2Desc')}</p>
              </div>

              <div>
                <h3 className="text-xl text-gray-900 mb-3">{t('privacyPolicy.share3Title')}</h3>
                <p>{t('privacyPolicy.share3Desc')}</p>
              </div>

              <div>
                <h3 className="text-xl text-gray-900 mb-3">{t('privacyPolicy.share4Title')}</h3>
                <p>{t('privacyPolicy.share4Desc')}</p>
              </div>

              <div>
                <h3 className="text-xl text-gray-900 mb-3">{t('privacyPolicy.share5Title')}</h3>
                <p>{t('privacyPolicy.share5Desc')}</p>
              </div>
            </div>
          </section>

          {/* 4. Data Security */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6 flex items-center gap-3">
              <Lock className="w-8 h-8 text-teal-600" />
              {t('privacyPolicy.section4Title')}
            </h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('privacyPolicy.section4Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.security1Title')}</strong> {t('privacyPolicy.security1Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.security2Title')}</strong> {t('privacyPolicy.security2Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.security3Title')}</strong> {t('privacyPolicy.security3Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.security4Title')}</strong> {t('privacyPolicy.security4Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.security5Title')}</strong> {t('privacyPolicy.security5Desc')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 5. Your Rights */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('privacyPolicy.section5Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('privacyPolicy.section5Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.right1Title')}</strong> {t('privacyPolicy.right1Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.right2Title')}</strong> {t('privacyPolicy.right2Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.right3Title')}</strong> {t('privacyPolicy.right3Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.right4Title')}</strong> {t('privacyPolicy.right4Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.right5Title')}</strong> {t('privacyPolicy.right5Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.right6Title')}</strong> {t('privacyPolicy.right6Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.right7Title')}</strong> {t('privacyPolicy.right7Desc')}</span>
                </li>
              </ul>
              <p className="mt-6">
                {t('privacyPolicy.section5Contact')} <a href="mailto:privacy@mediloop.com" className="text-teal-600 hover:text-teal-700">privacy@mediloop.com</a>
              </p>
            </div>
          </section>

          {/* 6. Data Retention */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('privacyPolicy.section6Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('privacyPolicy.section6Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('privacyPolicy.retention1')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('privacyPolicy.retention2')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('privacyPolicy.retention3')}</span>
                </li>
              </ul>
              <p className="mt-4">
                {t('privacyPolicy.retention4')}
              </p>
            </div>
          </section>

          {/* 7. International Transfers */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('privacyPolicy.section7Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('privacyPolicy.section7Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('privacyPolicy.transfer1')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('privacyPolicy.transfer2')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('privacyPolicy.transfer3')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 8. Children's Privacy */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('privacyPolicy.section8Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('privacyPolicy.section8Desc')}</p>
            </div>
          </section>

          {/* 9. Cookies and Tracking */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('privacyPolicy.section9Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('privacyPolicy.section9Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.cookie1Title')}</strong> {t('privacyPolicy.cookie1Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.cookie2Title')}</strong> {t('privacyPolicy.cookie2Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('privacyPolicy.cookie3Title')}</strong> {t('privacyPolicy.cookie3Desc')}</span>
                </li>
              </ul>
              <p className="mt-4">{t('privacyPolicy.cookie4')}</p>
            </div>
          </section>

          {/* 10. Updates to This Policy */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('privacyPolicy.section10Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('privacyPolicy.section10Desc')}</p>
            </div>
          </section>

          {/* Contact Information */}
          <section className="mb-12">
            <div className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-3xl p-8">
              <h2 className="text-3xl text-gray-900 mb-6">{t('privacyPolicy.contactTitle')}</h2>
              
              <div className="space-y-4 text-gray-700">
                <p>{t('privacyPolicy.contactIntro')}</p>
                
                <div className="space-y-2">
                  <p>
                    <strong>{t('privacyPolicy.dpoTitle')}</strong><br />
                    {t('privacyPolicy.dpoEmail')} <a href="mailto:privacy@mediloop.com" className="text-teal-600 hover:text-teal-700">privacy@mediloop.com</a><br />
                    {t('privacyPolicy.dpoPhone')}
                  </p>
                  
                  <p>
                    <strong>{t('privacyPolicy.mailingTitle')}</strong><br />
                    {t('privacyPolicy.mailingLine1')}<br />
                    {t('privacyPolicy.mailingLine2')}<br />
                    {t('privacyPolicy.mailingLine3')}<br />
                    {t('privacyPolicy.mailingLine4')}
                  </p>
                </div>

                <div className="mt-6 pt-6 border-t border-teal-200">
                  <p className="text-sm">{t('privacyPolicy.complaintIntro')}</p>
                  <ul className="text-sm mt-2 space-y-1">
                    <li>{t('privacyPolicy.complaintLux')}</li>
                    <li>{t('privacyPolicy.complaintFr')}</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* CTA */}
        <div className="text-center mt-16 pt-12 border-t border-gray-200">
          <h3 className="text-2xl text-gray-900 mb-4">{t('privacyPolicy.ctaTitle')}</h3>
          <p className="text-gray-600 mb-8">{t('privacyPolicy.ctaDesc')}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button 
              size="lg" 
              className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 rounded-xl"
              onClick={() => window.location.href = '#/contact'}
            >
              {t('privacyPolicy.ctaBtn1')}
            </Button>
            <Button 
              size="lg" 
              variant="outline"
              className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl"
              onClick={() => window.location.href = '#/help'}
            >
              {t('privacyPolicy.ctaBtn2')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
