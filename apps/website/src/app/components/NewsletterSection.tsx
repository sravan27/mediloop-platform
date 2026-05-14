import { Mail, ArrowRight } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import doctorImage from "figma:asset/3e4d113c5faddc65b3a035ddc2641df71e1d5bad.png";
import { useLanguage } from "../contexts/LanguageContext";

export function NewsletterSection() {
  const { t } = useLanguage();

  return (
    <section className="py-24 bg-gradient-to-br from-teal-50 via-white to-cyan-50">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="bg-gradient-to-r from-teal-500 to-cyan-600 rounded-3xl overflow-hidden shadow-2xl">
          <div className="grid lg:grid-cols-2 items-center">
            {/* Content */}
            <div className="p-12 lg:p-16 text-white">
              <div className="inline-flex items-center space-x-2 bg-white/20 rounded-full px-4 py-2 mb-6">
                <Mail className="w-4 h-4" />
                <span className="text-sm font-medium">{t('newsletter.badge')}</span>
              </div>
              
              <h2 className="text-4xl lg:text-5xl font-bold mb-6">
                {t('newsletter.title')}
              </h2>
              
              <p className="text-xl text-teal-100 mb-8 max-w-lg">
                {t('newsletter.description')}
              </p>

              {/* Newsletter Form */}
              <div className="flex flex-col sm:flex-row gap-4 max-w-lg">
                <div className="flex-1">
                  <Input 
                    type="email" 
                    placeholder={t('newsletter.emailPlaceholder')}
                    className="w-full px-6 py-4 rounded-xl border-0 bg-white/90 text-gray-900 placeholder-gray-600 focus:bg-white focus:ring-2 focus:ring-teal-300"
                  />
                </div>
                <Button size="lg" className="bg-white text-teal-600 hover:bg-gray-100 px-8 py-4 rounded-xl font-semibold whitespace-nowrap">
                  {t('newsletter.subscribe')}
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </div>

              <p className="text-sm text-teal-200 mt-4">
                {t('newsletter.privacyNote')}
              </p>

              {/* Stats */}
              <div className="flex items-center space-x-8 mt-8">
                <div>
                  <div className="text-2xl font-bold">50K+</div>
                  <div className="text-sm text-teal-200">Subscribers</div>
                </div>
                <div>
                  <div className="text-2xl font-bold">4.9★</div>
                  <div className="text-sm text-teal-200">Rating</div>
                </div>
                <div>
                  <div className="text-2xl font-bold">Weekly</div>
                  <div className="text-sm text-teal-200">Updates</div>
                </div>
              </div>
            </div>

            {/* Doctor Image */}
            <div className="relative h-64 lg:h-full min-h-96">
              <div className="absolute inset-0 flex items-end justify-center p-8">
                <img 
                  src={doctorImage}
                  alt="Friendly Doctor"
                  className="h-full w-auto object-contain max-h-96"
                />
              </div>
              {/* Decorative elements */}
              <div className="absolute top-8 right-8 w-20 h-20 bg-white/20 rounded-full"></div>
              <div className="absolute bottom-8 left-8 w-12 h-12 bg-white/10 rounded-full"></div>
              <div className="absolute top-1/2 left-8 w-6 h-6 bg-white/30 rounded-full"></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}