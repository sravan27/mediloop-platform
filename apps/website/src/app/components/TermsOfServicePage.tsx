import { FileText, AlertCircle, CheckCircle, Scale, Shield } from "lucide-react";
import { Button } from "./ui/button";
import { useLanguage } from "../contexts/LanguageContext";

export function TermsOfServicePage() {
  const { t } = useLanguage();
  
  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-teal-50 via-white to-blue-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="text-center space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-3xl mb-6">
              <Scale className="w-10 h-10 text-teal-600" />
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl text-gray-900">
              {t('termsOfService.title')}
            </h1>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              {t('termsOfService.description')}
            </p>
            <p className="text-sm text-gray-500">
              {t('termsOfService.lastUpdated')}: November 16, 2025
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
                  <h3 className="text-lg text-gray-900 mb-2">{t('termsOfService.agreementTitle')}</h3>
                  <p className="text-gray-700 mb-0">
                    {t('termsOfService.agreementDesc')}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 1. Service Description */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section1Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section1Intro')}</p>
              
              <p>{t('termsOfService.section1ServicesIntro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.service1')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.service2')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.service3')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.service4')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.service5')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.service6')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 2. User Eligibility */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section2Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section2Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.eligibility1')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.eligibility2')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.eligibility3')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.eligibility4')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 3. Account Registration */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section3Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section3Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.account1')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.account2')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.account3')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.account4')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.account5')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 4. Healthcare Provider Relationship */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section4Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <div className="bg-amber-50 border-l-4 border-amber-500 p-6 rounded-r-xl">
                <div className="flex gap-3">
                  <AlertCircle className="w-6 h-6 text-amber-600 flex-shrink-0" />
                  <div>
                    <h4 className="text-gray-900 mb-2">{t('termsOfService.section4NoticeTitle')}</h4>
                    <p className="text-gray-700 mb-0">
                      {t('termsOfService.section4NoticeDesc')}
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-6">{t('termsOfService.section4Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.provider1')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.provider2')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.provider3')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.provider4')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 5. Acceptable Use */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section5Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section5Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.prohibited1')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.prohibited2')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.prohibited3')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.prohibited4')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.prohibited5')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.prohibited6')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.prohibited7')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.prohibited8')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 6. Payment and Fees */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section6Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section6Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.payment1')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.payment2')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.payment3')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.payment4')}</span>
                </li>
              </ul>
              
              <p className="mt-4">{t('termsOfService.section6Refund')}</p>
            </div>
          </section>

          {/* 7. Intellectual Property */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section7Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section7Intro')}</p>
              
              <p>{t('termsOfService.section7NotAllowed')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.ip1')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.ip2')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.ip3')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 8. Privacy and Data Protection */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6 flex items-center gap-3">
              <Shield className="w-8 h-8 text-teal-600" />
              {t('termsOfService.section8Title')}
            </h2>
            
            <div className="space-y-4 text-gray-700">
              <p>
                {t('termsOfService.section8Desc1')} <a href="#/privacy" className="text-teal-600 hover:text-teal-700">{t('termsOfService.section8PrivacyLink')}</a>{t('termsOfService.section8Desc2')}
              </p>
              
              <p>{t('termsOfService.section8Desc3')}</p>
            </div>
          </section>

          {/* 9. Disclaimers and Limitations */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section9Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <div className="bg-red-50 border-l-4 border-red-600 p-6 rounded-r-xl">
                <div className="flex gap-3">
                  <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
                  <div>
                    <h4 className="text-gray-900 mb-2">{t('termsOfService.section9NoticeTitle')}</h4>
                    <p className="text-gray-700 mb-0">
                      {t('termsOfService.section9NoticeDesc')}
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-6">{t('termsOfService.section9Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <span>• {t('termsOfService.liability1')}</span>
                </li>
                <li className="flex gap-2">
                  <span>• {t('termsOfService.liability2')}</span>
                </li>
                <li className="flex gap-2">
                  <span>• {t('termsOfService.liability3')}</span>
                </li>
                <li className="flex gap-2">
                  <span>• {t('termsOfService.liability4')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 10. Indemnification */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section10Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section10Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <span>• {t('termsOfService.indemnity1')}</span>
                </li>
                <li className="flex gap-2">
                  <span>• {t('termsOfService.indemnity2')}</span>
                </li>
                <li className="flex gap-2">
                  <span>• {t('termsOfService.indemnity3')}</span>
                </li>
                <li className="flex gap-2">
                  <span>• {t('termsOfService.indemnity4')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* 11. Termination */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section11Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section11Intro')}</p>
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.termination1')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.termination2')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.termination3')}</span>
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{t('termsOfService.termination4')}</span>
                </li>
              </ul>
              
              <p className="mt-4">{t('termsOfService.section11UserTerm')}</p>
            </div>
          </section>

          {/* 12. Governing Law */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section12Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section12Intro')}</p>
              <ol className="space-y-2 list-decimal list-inside">
                <li>{t('termsOfService.dispute1')}</li>
                <li>{t('termsOfService.dispute2')}</li>
                <li>{t('termsOfService.dispute3')}</li>
              </ol>
              
              <p className="mt-4">{t('termsOfService.section12Consumer')}</p>
            </div>
          </section>

          {/* 13. Changes to Terms */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section13Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <p>{t('termsOfService.section13Desc')}</p>
            </div>
          </section>

          {/* 14. Miscellaneous */}
          <section className="mb-12">
            <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.section14Title')}</h2>
            
            <div className="space-y-4 text-gray-700">
              <ul className="space-y-2">
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('termsOfService.misc1Title')}</strong> {t('termsOfService.misc1Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('termsOfService.misc2Title')}</strong> {t('termsOfService.misc2Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('termsOfService.misc3Title')}</strong> {t('termsOfService.misc3Desc')}</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span><strong>{t('termsOfService.misc4Title')}</strong> {t('termsOfService.misc4Desc')}</span>
                </li>
              </ul>
            </div>
          </section>

          {/* Contact Information */}
          <section className="mb-12">
            <div className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-3xl p-8">
              <h2 className="text-3xl text-gray-900 mb-6">{t('termsOfService.contactTitle')}</h2>
              
              <div className="space-y-4 text-gray-700">
                <p>{t('termsOfService.contactIntro')}</p>
                
                <div className="space-y-2">
                  <p>
                    <strong>{t('termsOfService.legalDeptTitle')}</strong><br />
                    {t('termsOfService.legalEmail')} <a href="mailto:legal@mediloop.com" className="text-teal-600 hover:text-teal-700">legal@mediloop.com</a><br />
                    {t('termsOfService.legalPhone')}
                  </p>
                  
                  <p>
                    <strong>{t('termsOfService.mailingTitle')}</strong><br />
                    {t('termsOfService.mailingLine1')}<br />
                    {t('termsOfService.mailingLine2')}<br />
                    {t('termsOfService.mailingLine3')}<br />
                    {t('termsOfService.mailingLine4')}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* CTA */}
        <div className="text-center mt-16 pt-12 border-t border-gray-200">
          <h3 className="text-2xl text-gray-900 mb-4">{t('termsOfService.ctaTitle')}</h3>
          <p className="text-gray-600 mb-8">{t('termsOfService.ctaDesc')}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button 
              size="lg" 
              className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 rounded-xl"
              onClick={() => window.location.href = '#/contact'}
            >
              {t('termsOfService.ctaBtn1')}
            </Button>
            <Button 
              size="lg" 
              variant="outline"
              className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl"
              onClick={() => window.location.href = '#/help'}
            >
              {t('termsOfService.ctaBtn2')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
