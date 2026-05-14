import { Truck, MapPin, Clock, Shield, CheckCircle, ArrowRight, Package, Bell, QrCode } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { useLanguage } from "../contexts/LanguageContext";

export function MedicationDeliveryPage() {
  const { t } = useLanguage();
  
  const features = [
    {
      icon: <Truck className="w-6 h-6" />,
      title: t('delivery.feature1Title'),
      description: t('delivery.feature1Desc')
    },
    {
      icon: <MapPin className="w-6 h-6" />,
      title: t('delivery.feature2Title'),
      description: t('delivery.feature2Desc')
    },
    {
      icon: <QrCode className="w-6 h-6" />,
      title: t('delivery.feature3Title'),
      description: t('delivery.feature3Desc')
    },
    {
      icon: <Bell className="w-6 h-6" />,
      title: t('delivery.feature4Title'),
      description: t('delivery.feature4Desc')
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: t('delivery.feature5Title'),
      description: t('delivery.feature5Desc')
    },
    {
      icon: <Package className="w-6 h-6" />,
      title: t('delivery.feature6Title'),
      description: t('delivery.feature6Desc')
    }
  ];

  const steps = [
    {
      number: 1,
      title: t('delivery.step1Title'),
      description: t('delivery.step1Desc'),
      image: "https://images.unsplash.com/photo-1758691462749-a95ce1bd7f96?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwcHJlc2NyaXB0aW9uJTIwbWVkaWNhbHxlbnwxfHx8fDE3NjE4MDAyNDV8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 2,
      title: t('delivery.step2Title'),
      description: t('delivery.step2Desc'),
      image: "https://images.unsplash.com/photo-1655823969846-6101948ceb1a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwcmVzY3JpcHRpb24lMjBtZWRpY2F0aW9uJTIwZGVsaXZlcnl8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 3,
      title: t('delivery.step3Title'),
      description: t('delivery.step3Desc'),
      image: "https://images.unsplash.com/photo-1586528243235-c6e6c4a4ccbf?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtZWRpY2F0aW9uJTIwZGVsaXZlcnklMjBwYWNrYWdlfGVufDF8fHx8MTc2MTgwMDI0Nnww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 4,
      title: t('delivery.step4Title'),
      description: t('delivery.step4Desc'),
      image: "https://images.unsplash.com/photo-1620455800201-7f00aeef12ed?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkZWxpdmVyeSUyMGRyaXZlciUyMHBhY2thZ2V8ZW58MXx8fHwxNzYxNDg4MDk1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    }
  ];

  const deliveryOptions = [
    {
      title: t('delivery.option1Title'),
      description: t('delivery.option1Desc'),
      price: t('delivery.option1Price'),
      icon: <Truck className="w-5 h-5" />
    },
    {
      title: t('delivery.option2Title'),
      description: t('delivery.option2Desc'),
      price: t('delivery.option2Price'),
      icon: <Clock className="w-5 h-5" />
    },
    {
      title: t('delivery.option3Title'),
      description: t('delivery.option3Desc'),
      price: t('delivery.option3Price'),
      icon: <Clock className="w-5 h-5" />
    },
    {
      title: t('delivery.option4Title'),
      description: t('delivery.option4Desc'),
      price: t('delivery.option4Price'),
      icon: <CheckCircle className="w-5 h-5" />
    }
  ];

  const benefits = [
    t('delivery.benefit1'),
    t('delivery.benefit2'),
    t('delivery.benefit3'),
    t('delivery.benefit4'),
    t('delivery.benefit5'),
    t('delivery.benefit6')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-violet-50 via-blue-50 to-teal-50 py-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-500 to-blue-500 text-white shadow-lg mb-4">
              <Truck className="w-10 h-10" />
            </div>
            <h1 className="text-5xl text-gray-900">{t('delivery.title')}</h1>
            <p className="text-xl text-gray-600">
              {t('delivery.subtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
              <Button className="bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-700 hover:to-blue-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('delivery.orderDelivery')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-violet-600 text-violet-600 hover:bg-violet-50 px-10 py-6 text-lg rounded-xl">
                {t('delivery.trackOrder')}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">{t('delivery.howItWorks')}</h2>
            <p className="text-xl text-gray-600">
              {t('delivery.howItWorksSubtitle')}
            </p>
          </div>

          <div className="space-y-24">
            {steps.map((step, index) => (
              <div 
                key={index}
                className={`flex flex-col ${index % 2 === 0 ? 'lg:flex-row' : 'lg:flex-row-reverse'} gap-12 items-center`}
              >
                <div className="flex-1">
                  <div className="relative rounded-2xl overflow-hidden shadow-xl">
                    <ImageWithFallback 
                      src={step.image}
                      alt={step.title}
                      className="w-full h-96 object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
                    <div className="absolute top-6 left-6 w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg">
                      <span className="text-2xl bg-gradient-to-r from-violet-600 to-blue-600 bg-clip-text text-transparent">{step.number}</span>
                    </div>
                  </div>
                </div>
                <div className="flex-1 space-y-6">
                  <h3 className="text-3xl text-gray-900">{step.title}</h3>
                  <p className="text-lg text-gray-600 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-violet-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('delivery.deliveryFeatures')}</h2>
            <p className="text-lg text-gray-600">
              {t('delivery.deliveryFeaturesSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {features.map((feature, index) => (
              <Card key={index} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-violet-100 to-blue-100 text-violet-600 mb-4">
                  {feature.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Delivery Options */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('delivery.deliveryOptions')}</h2>
            <p className="text-lg text-gray-600">
              {t('delivery.deliveryOptionsSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
            {deliveryOptions.map((option, index) => (
              <Card key={index} className="p-6 bg-white border-2 border-gray-200 hover:border-violet-500 hover:shadow-xl transition-all">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-violet-100 to-blue-100 text-violet-600 mb-4">
                  {option.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{option.title}</h3>
                <p className="text-sm text-gray-600 mb-4">{option.description}</p>
                <div className="text-2xl text-violet-600">{option.price}</div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('delivery.whyChoose')}</h2>
            <p className="text-lg text-gray-600">
              {t('delivery.whyChooseSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {benefits.map((benefit, index) => (
              <div key={index} className="flex items-start gap-3 p-4 rounded-xl bg-white shadow-md">
                <div className="text-teal-600 mt-1">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <p className="text-gray-900">{benefit}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-violet-600 to-blue-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('delivery.ctaTitle')}</h2>
            <p className="text-xl text-violet-50">
              {t('delivery.ctaSubtitle')}
            </p>
            <Button className="bg-white text-violet-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
              {t('delivery.startDelivery')}
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}