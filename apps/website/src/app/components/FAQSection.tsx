import { useLanguage } from "../contexts/LanguageContext";
import { Badge } from "./ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./ui/accordion";
import { Button } from "./ui/button";
import { Link } from "react-router-dom";
import { HelpCircle } from "lucide-react";

interface FAQSectionProps {
  limit?: number;
  showViewAll?: boolean;
}

export function FAQSection({ limit, showViewAll = false }: FAQSectionProps) {
  const { t } = useLanguage();

  const handleViewAllClick = () => {
    // Set loading flag in sessionStorage
    sessionStorage.setItem('faqScrollLoading', 'true');
  };

  const allFaqs = [
    {
      question: t('faq.q1'),
      answer: t('faq.a1')
    },
    {
      question: t('faq.q2'),
      answer: t('faq.a2')
    },
    {
      question: t('faq.q3'),
      answer: t('faq.a3')
    },
    {
      question: t('faq.q4'),
      answer: t('faq.a4')
    },
    {
      question: t('faq.q5'),
      answer: t('faq.a5')
    },
    {
      question: t('faq.q6'),
      answer: t('faq.a6')
    }
  ];

  // Limit FAQs if limit prop is provided
  const faqs = limit ? allFaqs.slice(0, limit) : allFaqs;

  return (
    <section id="faq" className="py-24 bg-gradient-to-br from-white via-gray-50 to-teal-50 scroll-mt-32">
      <div className="w-full px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-16">
          <Badge className="bg-teal-100 text-teal-700 rounded-full px-4 py-2 mb-6">
            <HelpCircle className="w-4 h-4" />
            <span className="text-sm">{t('faq.badge')}</span>
          </Badge>
          <h2 className="text-4xl lg:text-5xl mb-6">
            {t('faq.title')}
          </h2>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            {t('faq.description')}
          </p>
        </div>

        {/* FAQ Accordion */}
        <div className="max-w-5xl mx-auto">
          <Accordion type="single" collapsible className="w-full space-y-4">
            {faqs.map((faq, index) => (
              <AccordionItem 
                key={index} 
                value={`item-${index}`}
                className="border border-gray-200 rounded-2xl px-6 bg-white data-[state=open]:border-teal-500 transition-all"
              >
                <AccordionTrigger className="text-left hover:no-underline py-6 text-lg">
                  <span className="pr-4">{faq.question}</span>
                </AccordionTrigger>
                <AccordionContent className="text-gray-600 pb-6 pt-2">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>

        {/* Additional Help */}
        <div className="mt-12 text-center">
          {showViewAll ? (
            <>
              <p className="text-gray-600 mb-4">
                {t('common.needMoreAnswers')}
              </p>
              <Link to="/help#faq" onClick={handleViewAllClick}>
                <Button size="lg" className="bg-teal-600 text-white rounded-xl hover:bg-teal-700 transition-colors px-8 py-6">
                  {t('common.viewAllFAQs')}
                </Button>
              </Link>
            </>
          ) : (
            <>
              <p className="text-gray-600 mb-4">
                {t('common.stillHaveQuestions')}
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <a 
                  href="mailto:support@mediloop.com"
                  className="inline-flex items-center justify-center px-6 py-3 bg-white text-teal-600 rounded-xl border-2 border-teal-600 hover:bg-teal-50 transition-colors"
                >
                  {t('common.emailSupport')}
                </a>
                <a 
                  href="tel:+15551234567"
                  className="inline-flex items-center justify-center px-6 py-3 bg-teal-600 text-white rounded-xl hover:bg-teal-700 transition-colors"
                >
                  {t('common.callUs')}
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}