import { Facebook, Twitter, Instagram, Linkedin, CreditCard, Shield, Heart } from "lucide-react";
import mediloopLogo from "figma:asset/d42e637aed9b95bedc02c3e1d6cca97f04e824fc.png";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { useLanguage } from "../contexts/LanguageContext";
import {
  getCareersHomeUrl,
  getDevelopersHomeUrl,
} from "../../lib/publicAppUrls";

export function Footer() {
  const { t } = useLanguage();

  const companyLinks = [
    { label: t('footer.aboutUs'), href: "#/about-us" },
    { label: t('footer.careers'), href: getCareersHomeUrl(), external: true, testId: "footer-careers-link" },
    { label: t('footer.press'), href: "#/press" },
    { label: t('footer.blog'), href: "#/blog" },
    { label: t('footer.rewards'), href: "#/rewards" },
    { label: "Developers", href: getDevelopersHomeUrl(), external: true, testId: "footer-developers-link" }
  ];

  const supportLinks = [
    { label: t('footer.helpCenter'), href: "#/help" },
    { label: t('footer.safety'), href: "#/safety" },
    { label: t('footer.guidelines'), href: "#/guidelines" },
    { label: t('footer.contact'), href: "#/contact" }
  ];

  const legalLinks = [
    { label: t('footer.cookies'), href: "#/cookie-settings" },
    { label: t('footer.privacy'), href: "#/privacy" },
    { label: t('footer.terms'), href: "#/terms" },
    { label: t('footer.legalNotices'), href: "#/legal-notice" }
  ];

  const installLinks = [
    { label: t('footer.appStore'), href: "#" },
    { label: t('footer.googlePlay'), href: "#" }
  ];

  return (
    <footer className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-white">
      {/* Main Footer Content */}
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-8 lg:gap-12">
          
          {/* Brand Section - Spans 2 columns */}
          <div className="lg:col-span-2">
            {/* Logo and Brand */}
            <div className="flex items-center mb-6">
              <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-lg p-1.5 overflow-hidden">
                <img 
                  src={mediloopLogo}
                  alt="Mediloop"
                  className="w-full h-full object-cover scale-105"
                />
              </div>
              <span className="text-xl ml-3">Mediloop</span>
            </div>

            {/* Brand Description */}
            <p className="text-gray-400 leading-relaxed mb-6 text-sm">
              {t('footer.tagline')}
            </p>

            {/* Social Links */}
            <div className="flex gap-3">
              <Tooltip>
                <TooltipTrigger asChild>
                  <a href="#" className="w-10 h-10 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-teal-600 transition-all hover:scale-110" aria-label="Facebook">
                    <Facebook className="w-5 h-5" />
                  </a>
                </TooltipTrigger>
                <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                  Follow us on Facebook
                </TooltipContent>
              </Tooltip>
              
              <Tooltip>
                <TooltipTrigger asChild>
                  <a href="#" className="w-10 h-10 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-teal-600 transition-all hover:scale-110" aria-label="Twitter">
                    <Twitter className="w-5 h-5" />
                  </a>
                </TooltipTrigger>
                <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                  Follow us on Twitter
                </TooltipContent>
              </Tooltip>
              
              <Tooltip>
                <TooltipTrigger asChild>
                  <a href="#" className="w-10 h-10 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-teal-600 transition-all hover:scale-110" aria-label="Instagram">
                    <Instagram className="w-5 h-5" />
                  </a>
                </TooltipTrigger>
                <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                  Follow us on Instagram
                </TooltipContent>
              </Tooltip>
              
              <Tooltip>
                <TooltipTrigger asChild>
                  <a href="#" className="w-10 h-10 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-teal-600 transition-all hover:scale-110" aria-label="LinkedIn">
                    <Linkedin className="w-5 h-5" />
                  </a>
                </TooltipTrigger>
                <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                  Follow us on LinkedIn
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Company Links */}
          <div>
            <h3 className="text-sm uppercase tracking-wider mb-5">{t('footer.company')}</h3>
            <ul className="space-y-3">
              {companyLinks.map((link, index) => (
                <li key={index}>
                  <a 
                    href={link.href}
                    {...(link.external
                      ? { target: "_blank", rel: "noopener noreferrer" }
                      : {})}
                    data-testid={"testId" in link ? link.testId : undefined}
                    className="text-sm text-gray-400 hover:text-teal-400 transition-colors"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Support Links */}
          <div>
            <h3 className="text-sm uppercase tracking-wider mb-5">{t('footer.support')}</h3>
            <ul className="space-y-3">
              {supportLinks.map((link, index) => (
                <li key={index}>
                  <a 
                    href={link.href} 
                    className="text-sm text-gray-400 hover:text-teal-400 transition-colors"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal Links */}
          <div>
            <h3 className="text-sm uppercase tracking-wider mb-5">{t('footer.legal')}</h3>
            <ul className="space-y-3">
              {legalLinks.map((link, index) => (
                <li key={index}>
                  <a 
                    href={link.href} 
                    className="text-sm text-gray-400 hover:text-teal-400 transition-colors"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Install App */}
          <div>
            <h3 className="text-sm uppercase tracking-wider mb-5">Install App</h3>
            <div className="space-y-3">
              {/* App Store Badge */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <a 
                    href="#" 
                    className="block hover:opacity-80 transition-opacity"
                    aria-label="Download on the App Store"
                  >
                    <svg width="135" height="40" viewBox="0 0 135 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <rect width="135" height="40" rx="5" fill="black"/>
                      <path d="M30.2852 20.0078C30.3047 17.9141 31.7031 16.0742 33.6758 15.3398C32.6328 13.8984 30.9648 13.0781 29.1992 13.0469C27.3203 12.8633 25.5 14.1211 24.5391 14.1211C23.5586 14.1211 22.0703 13.0664 20.5234 13.0977C18.5156 13.1602 16.6563 14.2969 15.6523 16.0547C13.5391 19.6484 15.1289 24.8828 17.1563 27.7422C18.1719 29.1445 19.3594 30.7148 20.9063 30.6602C22.4141 30.5977 22.9883 29.6953 24.8086 29.6953C26.6094 29.6953 27.1445 30.6602 28.7188 30.625C30.3398 30.5977 31.3711 29.2031 32.3477 27.7891C33.1484 26.7227 33.7617 25.5234 34.1641 24.2422C31.7891 23.2891 30.2891 21.0234 30.2852 20.0078Z" fill="white"/>
                      <path d="M27.6016 11.4414C28.4766 10.3945 28.9375 9.05859 28.8867 7.70313C27.5664 7.79688 26.332 8.42969 25.4414 9.46875C24.5703 10.4883 24.0898 11.8125 24.1602 13.1406C25.4883 13.1523 26.7461 12.5195 27.6016 11.4414Z" fill="white"/>
                      <text x="42" y="13" fill="white" fontSize="10" fontFamily="system-ui, -apple-system, sans-serif">Download on the</text>
                      <text x="42" y="27" fill="white" fontSize="17" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="600">App Store</text>
                    </svg>
                  </a>
                </TooltipTrigger>
                <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                  Coming Soon
                </TooltipContent>
              </Tooltip>

              {/* Google Play Badge */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <a 
                    href="#" 
                    className="block hover:opacity-80 transition-opacity"
                    aria-label="Get it on Google Play"
                  >
                    <svg width="135" height="40" viewBox="0 0 135 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <rect width="135" height="40" rx="5" fill="black"/>
                      <path d="M8.44531 7.5C7.99219 7.97656 7.73438 8.66406 7.73438 9.58594V30.4141C7.73438 31.3359 7.99219 32.0234 8.44531 32.5L8.55469 32.6016L20.8516 20.3047V20V19.6953L8.55469 7.39844L8.44531 7.5Z" fill="url(#paint0_linear)"/>
                      <path d="M24.9297 24.3828L20.8516 20.3047V20V19.6953L24.9336 15.6133L25.0625 15.6875L29.8906 18.4609C31.25 19.2422 31.25 20.7578 29.8906 21.543L25.0625 24.3125L24.9297 24.3828Z" fill="url(#paint1_linear)"/>
                      <path d="M25.0625 24.3125L20.8516 20.1016L8.44531 32.5078C8.98438 33.0781 9.85156 33.1484 10.8984 32.5781L25.0625 24.3125Z" fill="url(#paint2_linear)"/>
                      <path d="M25.0625 15.6875L10.8984 7.42188C9.85156 6.85156 8.98438 6.92188 8.44531 7.49219L20.8516 19.8984L25.0625 15.6875Z" fill="url(#paint3_linear)"/>
                      <defs>
                        <linearGradient id="paint0_linear" x1="19.0234" y1="8.85156" x2="4.28906" y2="-5.88281" gradientUnits="userSpaceOnUse">
                          <stop stopColor="#00A0FF"/>
                          <stop offset="0.0066" stopColor="#00A1FF"/>
                          <stop offset="0.2601" stopColor="#00BEFF"/>
                          <stop offset="0.5122" stopColor="#00D2FF"/>
                          <stop offset="0.7604" stopColor="#00DFFF"/>
                          <stop offset="1" stopColor="#00E3FF"/>
                        </linearGradient>
                        <linearGradient id="paint1_linear" x1="31.3672" y1="20" x2="7.26562" y2="20" gradientUnits="userSpaceOnUse">
                          <stop stopColor="#FFE000"/>
                          <stop offset="0.4087" stopColor="#FFBD00"/>
                          <stop offset="0.7754" stopColor="#FFA500"/>
                          <stop offset="1" stopColor="#FF9C00"/>
                        </linearGradient>
                        <linearGradient id="paint2_linear" x1="22.8516" y1="22.4531" x2="1.98438" y2="43.3203" gradientUnits="userSpaceOnUse">
                          <stop stopColor="#FF3A44"/>
                          <stop offset="1" stopColor="#C31162"/>
                        </linearGradient>
                        <linearGradient id="paint3_linear" x1="5.8125" y1="-1.60156" x2="15.5625" y2="8.14844" gradientUnits="userSpaceOnUse">
                          <stop stopColor="#32A071"/>
                          <stop offset="0.0685" stopColor="#2DA771"/>
                          <stop offset="0.4762" stopColor="#15CF74"/>
                          <stop offset="0.8009" stopColor="#06E775"/>
                          <stop offset="1" stopColor="#00F076"/>
                        </linearGradient>
                      </defs>
                      <text x="42" y="13" fill="white" fontSize="9" fontFamily="system-ui, -apple-system, sans-serif">GET IT ON</text>
                      <text x="42" y="27" fill="white" fontSize="16" fontFamily="system-ui, -apple-system, sans-serif" fontWeight="500">Google Play</text>
                    </svg>
                  </a>
                </TooltipTrigger>
                <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                  Coming Soon
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>

        {/* Payment Methods & Trust Badges Section */}
        <div className="mt-12 pt-8 border-t border-gray-800">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            {/* Payment Methods */}
            <div>
              <h4 className="text-sm uppercase tracking-wider text-gray-400 mb-4">Secured Payment Methods</h4>
              <div className="flex items-center gap-3 flex-wrap">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="px-3 py-2 bg-gray-800 rounded-lg flex items-center justify-center border border-gray-700 cursor-pointer hover:border-teal-600 transition-colors">
                      <CreditCard className="w-5 h-4 text-blue-400" />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                    Credit & Debit Cards
                  </TooltipContent>
                </Tooltip>
                
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="px-3 py-2 bg-gray-800 rounded-lg flex items-center justify-center border border-gray-700 cursor-pointer hover:border-teal-600 transition-colors">
                      <span className="text-xs text-yellow-400">VISA</span>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                    Visa Cards Accepted
                  </TooltipContent>
                </Tooltip>
                
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="px-3 py-2 bg-gray-800 rounded-lg flex items-center justify-center border border-gray-700 cursor-pointer hover:border-teal-600 transition-colors">
                      <span className="text-xs text-red-400">MC</span>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                    Mastercard Accepted
                  </TooltipContent>
                </Tooltip>
                
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="px-3 py-2 bg-gray-800 rounded-lg flex items-center justify-center border border-gray-700 cursor-pointer hover:border-teal-600 transition-colors">
                      <span className="text-xs text-purple-400">stripe</span>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                    Powered by Stripe
                  </TooltipContent>
                </Tooltip>
                
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="px-3 py-2 bg-gray-800 rounded-lg flex items-center justify-center border border-gray-700 cursor-pointer hover:border-teal-600 transition-colors">
                      <Shield className="w-4 h-4 text-green-400" />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                    SSL Secured Payments
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Trust Badges */}
            <div className="flex items-center gap-4 flex-wrap">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 rounded-lg border border-gray-700 cursor-pointer hover:border-teal-600 transition-colors">
                    <Shield className="w-4 h-4 text-green-400" />
                    <span className="text-xs text-gray-400">GDPR Compliant</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                  Your data is protected under GDPR regulations
                </TooltipContent>
              </Tooltip>
              
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 rounded-lg border border-gray-700 cursor-pointer hover:border-teal-600 transition-colors">
                    <Heart className="w-4 h-4 text-red-400" />
                    <span className="text-xs text-gray-400">Healthcare Certified</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent className="bg-teal-600 text-white border-teal-600" arrowClassName="fill-teal-600">
                  Certified healthcare platform compliant with medical standards
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-gray-800 bg-gray-900/50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-sm">
            <div className="text-gray-500">
              © 2024 Mediloop. All rights reserved.
            </div>
            <div className="flex items-center gap-6">
              <a href="#/privacy" className="text-gray-400 hover:text-teal-400 transition-colors">Privacy Policy</a>
              <a href="#/terms" className="text-gray-400 hover:text-teal-400 transition-colors">Terms of Service</a>
              <a href="#/cookie-settings" className="text-gray-400 hover:text-teal-400 transition-colors">Cookie Settings</a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}