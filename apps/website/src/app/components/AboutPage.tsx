import { Heart, Users, Zap, Stethoscope, Building2, Smartphone, Activity, Clock, Shield, CheckCircle, ArrowRight, Sparkles, Brain, Database } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import heroIllustration from "figma:asset/0d6e8f8dfcaf80d5ef3fd8df9323467c17eaa4ab.png";
import consultationIllustration from "figma:asset/7570fa621aa629b227e1e6fc82ec4ea5936252fc.png";
import medicationReminderImage from "figma:asset/715c6ba5a58f1b5c84b16a216dd8fe0c5753fa05.png";

export function AboutPage() {
  const healthCycleSteps = [
    {
      number: "01",
      title: "Book Your Consultation",
      description: "Schedule in-person or teleconsultation appointments with your GP through our intuitive platform. Your health journey starts here.",
      icon: <Stethoscope className="w-6 h-6" />,
      color: "from-teal-500 to-cyan-500"
    },
    {
      number: "02",
      title: "Smart Prescription Management",
      description: "Your doctor writes prescriptions digitally and sends them directly to your default pharmacy. Referral letters to specialists and nurses are automated.",
      icon: <Clock className="w-6 h-6" />,
      color: "from-blue-500 to-indigo-500"
    },
    {
      number: "03",
      title: "Seamless Pharmacy Connection",
      description: "Your pharmacist receives prescriptions instantly and prepares your medication. No more waiting, no more paper prescriptions.",
      icon: <Building2 className="w-6 h-6" />,
      color: "from-violet-500 to-purple-500"
    },
    {
      number: "04",
      title: "Delivered to Your Door",
      description: "Trusted Mediloop delivery partners bring your medication right to your doorstep. Fast, secure, and convenient.",
      icon: <Zap className="w-6 h-6" />,
      color: "from-pink-500 to-rose-500"
    },
    {
      number: "05",
      title: "Chronic Care & Reminders",
      description: "For chronic conditions, we automate prescription renewal reminders to your GP, ensuring you never run out of essential medications.",
      icon: <Heart className="w-6 h-6" />,
      color: "from-orange-500 to-amber-500"
    }
  ];

  const coreValues = [
    {
      icon: <Users className="w-8 h-8" />,
      title: "For Everyone",
      description: "Health is for all ages, families, individuals, and lifestyles - from wellness enthusiasts to sports lovers.",
      gradient: "gradient-teal"
    },
    {
      icon: <Smartphone className="w-8 h-8" />,
      title: "Technology-Powered",
      description: "Integration with wearables like Fitbit, Apple Watch, Schiller, and Kligo for seamless health monitoring.",
      gradient: "gradient-blue"
    },
    {
      icon: <Shield className="w-8 h-8" />,
      title: "Trusted Integrations",
      description: "Connected with Dossier Médical Partagé, CNS, Assurance Maladie, mutuelles, and health ministries.",
      gradient: "gradient-purple"
    },
    {
      icon: <Activity className="w-8 h-8" />,
      title: "Quality Care Focus",
      description: "Let health professionals focus on care while our AI assists with diagnostics and patient recommendations.",
      gradient: "gradient-pink"
    }
  ];

  const partnerships = [
    {
      category: "Healthcare Providers",
      items: ["All Medical Specialties", "Doctor's Cabinets", "Hospitals & Clinics", "Pharmacies"]
    },
    {
      category: "Wearable Technology",
      items: ["Apple Watch", "Fitbit", "Schiller", "Kligo"]
    },
    {
      category: "Health Organizations",
      items: ["CNS Luxembourg", "Assurance Maladie", "Mutuelles", "Ministry of Health"]
    },
    {
      category: "Digital Health",
      items: ["Dossier Médical Partagé", "IoT Brands", "Delivery Partners", "Healthtech Services"]
    }
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-teal-50 via-white to-blue-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <Badge className="bg-teal-600 hover:bg-teal-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                Your Health, One Loop
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">Health</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                    Made Right
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  Mediloop digitalizes the entire health cycle, connecting patients, doctors, pharmacists, 
                  and delivery partners in one seamless ecosystem.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 rounded-xl group">
                  Join the Loop
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  Learn More
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-teal-600">100K+</div>
                  <div className="text-sm text-gray-600">Patients</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">5K+</div>
                  <div className="text-sm text-gray-600">Doctors</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">2K+</div>
                  <div className="text-sm text-gray-600">Pharmacies</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src={heroIllustration} 
                  alt="Doctor consulting with patient"
                  className="w-full h-auto"
                />
              </div>
              {/* Floating elements */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Appointment Booked</div>
                    <div className="text-xs text-gray-500">Dr. Sarah Martinez</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Our Vision Section */}
      <div className="py-20 sm:py-32 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
            <Badge className="bg-blue-100 text-blue-700 px-4 py-2">Our Vision</Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900">
              Digitalizing Healthcare,{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                One Loop at a Time
              </span>
            </h2>
            <p className="text-xl text-gray-600 leading-relaxed">
              We are a team of health and tech-oriented professionals who believe in bringing the best of both worlds together. 
              Our mission is to solve real healthcare problems and make people's lives simpler, easier, and more effective.
            </p>
            <p className="text-lg text-gray-600 leading-relaxed">
              With Europe's population aging rapidly and chronic diseases on the rise, we need innovative solutions now more than ever. 
              More than one in three EU adults report having a chronic illness, and that number is growing. 
              We're here to make managing health accessible for everyone - whether you're young or old, an individual or caring for your entire family.
            </p>
          </div>

          {/* Core Values Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {coreValues.map((value, index) => (
              <div key={index} className="relative group h-full">
                <div className="relative bg-white rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-lg hover:shadow-2xl transition-all duration-500 hover:-translate-y-2 border border-gray-100 h-full flex flex-col">
                  <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-gradient-to-br ${value.gradient} p-3 sm:p-4 mb-4 sm:mb-6 text-white shadow-lg flex-shrink-0`}>
                    {value.icon}
                  </div>
                  <h3 className="text-xl sm:text-2xl mb-3 text-gray-900 flex-shrink-0">{value.title}</h3>
                  <p className="text-gray-600 leading-relaxed flex-grow">{value.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* The Complete Health Cycle */}
      <div className="py-20 sm:py-32 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6 mb-20">
            <Badge className="bg-teal-100 text-teal-700 px-4 py-2">The Mediloop Journey</Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900">
              Your Complete{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                Health Cycle
              </span>
            </h2>
            <p className="text-xl text-gray-600 leading-relaxed">
              From consultation to delivery, we've automated every step of your healthcare journey.
            </p>
          </div>

          {/* Health Cycle Steps */}
          <div className="space-y-8">
            {healthCycleSteps.map((step, index) => (
              <div key={index} className={`flex flex-col lg:flex-row gap-8 items-center ${index % 2 === 1 ? 'lg:flex-row-reverse' : ''}`}>
                <div className="flex-1 space-y-4">
                  <div className="flex items-center gap-4">
                    <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${step.color} flex items-center justify-center text-white shadow-lg`}>
                      {step.icon}
                    </div>
                    <div>
                      <div className="text-sm text-gray-500">Step {step.number}</div>
                      <h3 className="text-2xl text-gray-900">{step.title}</h3>
                    </div>
                  </div>
                  <p className="text-lg text-gray-600 leading-relaxed pl-20">
                    {step.description}
                  </p>
                </div>
                
                <div className="flex-1">
                  {index === 0 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl">
                      <ImageWithFallback 
                        src="https://images.unsplash.com/photo-1706777373948-4a6cdce75975?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxoZWFsdGhjYXJlJTIwdGVjaG5vbG9neSUyMGRpZ2l0YWx8ZW58MXx8fHwxNzYxNTIxNTcwfDA&ixlib=rb-4.1.0&q=80&w=1080"
                        alt="Healthcare technology"
                        className="w-full h-80 object-cover"
                      />
                    </div>
                  )}
                  {index === 1 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl">
                      <img 
                        src={consultationIllustration} 
                        alt="Medical consultation"
                        className="w-full h-auto"
                      />
                    </div>
                  )}
                  {index === 2 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl">
                      <ImageWithFallback 
                        src="https://images.unsplash.com/photo-1523243319451-54b60322f948?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMG1lZGljaW5lfGVufDF8fHx8MTc2MTQzMDcwNXww&ixlib=rb-4.1.0&q=80&w=1080"
                        alt="Pharmacy"
                        className="w-full h-80 object-cover"
                      />
                    </div>
                  )}
                  {index === 3 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl">
                      <ImageWithFallback 
                        src="https://images.unsplash.com/photo-1758691462126-2ee47c8bf9e7?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxmYW1pbHklMjBoZWFsdGhjYXJlfGVufDF8fHx8MTc2MTQ3MjI0M3ww&ixlib=rb-4.1.0&q=80&w=1080"
                        alt="Family healthcare"
                        className="w-full h-80 object-cover"
                      />
                    </div>
                  )}
                  {index === 4 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl bg-gray-50 max-w-md mx-auto">
                      <img 
                        src={medicationReminderImage} 
                        alt="Medication reminder notification"
                        className="w-full h-auto"
                      />
                    </div>
                  )}
                </div>

                {index < healthCycleSteps.length - 1 && (
                  <div className="lg:hidden w-full flex justify-center">
                    <div className="w-px h-12 bg-gradient-to-b from-gray-300 to-transparent"></div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AI & Technology Section */}
      <div className="py-20 sm:py-32 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <Badge className="bg-violet-100 text-violet-700 px-4 py-2 mb-6">AI-Powered Care</Badge>
              <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
                Smart Technology,{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-purple-600">
                  Human Touch
                </span>
              </h2>
              <div className="space-y-6 text-lg text-gray-600 leading-relaxed">
                <p>
                  Our AI assistant empowers healthcare professionals to deliver better care by assisting with diagnostics 
                  and providing evidence-based recommendations.
                </p>
                <p>
                  For patients, our intelligent system offers personalized health recommendations, medication reminders, 
                  and continuous health follow-ups based on shared data among all practitioners you visit.
                </p>
                <p>
                  This allows doctors, specialists, nurses, and pharmacists to focus on what truly matters: 
                  <strong className="text-gray-900"> delivering quality care to their patients</strong>.
                </p>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-6">
                <div className="bg-gradient-to-br from-violet-50 to-purple-50 p-6 rounded-2xl border border-violet-100">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-purple-500 flex items-center justify-center mb-4 shadow-lg">
                    <Brain className="w-6 h-6 text-white" />
                  </div>
                  <div className="text-lg text-gray-900">AI Diagnostics</div>
                  <div className="text-sm text-gray-600">Intelligent support</div>
                </div>
                <div className="bg-gradient-to-br from-teal-50 to-cyan-50 p-6 rounded-2xl border border-teal-100">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center mb-4 shadow-lg">
                    <Database className="w-6 h-6 text-white" />
                  </div>
                  <div className="text-lg text-gray-900">Shared Data</div>
                  <div className="text-sm text-gray-600">Complete history</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1758691463203-cce9d415b2b5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwaGVhbHRoJTIwaW5ub3ZhdGlvbnxlbnwxfHx8fDE3NjE1MjE1NzJ8MA&ixlib=rb-4.1.0&q=80&w=1080"
                  alt="Digital health innovation"
                  className="w-full h-[500px] object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Partnership Network */}
      <div className="py-20 sm:py-32 bg-gradient-to-br from-teal-50 via-white to-blue-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
            <Badge className="bg-teal-100 text-teal-700 px-4 py-2">Our Ecosystem</Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900">
              Trusted by{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                Healthcare Leaders
              </span>
            </h2>
            <p className="text-xl text-gray-600 leading-relaxed">
              Integration is key to efficient healthcare. We partner with the best in the industry.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {partnerships.map((partnership, index) => (
              <Card key={index} className="p-6 hover:shadow-lg transition-shadow border-gray-200">
                <h3 className="text-lg text-gray-900 mb-4 pb-4 border-b border-gray-200">
                  {partnership.category}
                </h3>
                <ul className="space-y-3">
                  {partnership.items.map((item, itemIndex) => (
                    <li key={itemIndex} className="flex items-start gap-2 text-gray-600">
                      <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>

          {/* Integration Badges */}
          <div className="mt-16 text-center">
            <p className="text-sm text-gray-600 mb-6">Key Integrations</p>
            <div className="flex flex-wrap justify-center gap-4">
              <Badge variant="outline" className="px-6 py-3 border-teal-200 text-teal-700">
                Dossier Médical Partagé
              </Badge>
              <Badge variant="outline" className="px-6 py-3 border-blue-200 text-blue-700">
                CNS Luxembourg
              </Badge>
              <Badge variant="outline" className="px-6 py-3 border-violet-200 text-violet-700">
                Assurance Maladie France
              </Badge>
              <Badge variant="outline" className="px-6 py-3 border-pink-200 text-pink-700">
                Mutuelles
              </Badge>
            </div>
          </div>
        </div>
      </div>

      {/* Medical Team Collaboration */}
      <div className="py-20 sm:py-32 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div className="relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1758574437870-f83c160efd82?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtZWRpY2FsJTIwdGVhbSUyMGNvbGxhYm9yYXRpb258ZW58MXx8fHwxNzYxNDg4MDMyfDA&ixlib=rb-4.1.0&q=80&w=1080"
                  alt="Medical team collaboration"
                  className="w-full h-[500px] object-cover"
                />
              </div>
            </div>

            <div>
              <Badge className="bg-blue-100 text-blue-700 px-4 py-2 mb-6">For Professionals</Badge>
              <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
                Supporting Every{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-teal-600">
                  Health Professional
                </span>
              </h2>
              <div className="space-y-6 text-lg text-gray-600 leading-relaxed mb-8">
                <p>
                  Mediloop works with all health professionals across every specialty - from doctor's cabinets 
                  to large hospitals and clinics.
                </p>
                <p>
                  Our platform streamlines communication between GPs, specialists, nurses, and pharmacists, 
                  ensuring seamless collaboration and continuity of care.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                  <CheckCircle className="w-6 h-6 text-teal-600 flex-shrink-0" />
                  <span className="text-gray-900">All medical specialties supported</span>
                </div>
                <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                  <CheckCircle className="w-6 h-6 text-teal-600 flex-shrink-0" />
                  <span className="text-gray-900">Hospitals, clinics, and private practices</span>
                </div>
                <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                  <CheckCircle className="w-6 h-6 text-teal-600 flex-shrink-0" />
                  <span className="text-gray-900">Automated referrals and communications</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="py-20 sm:py-32 bg-gradient-to-br from-teal-600 to-blue-600 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-8">
          <h2 className="text-4xl sm:text-5xl">
            Ready to Join the Loop?
          </h2>
          <p className="text-xl text-teal-50 leading-relaxed">
            Experience healthcare the way it should be - connected, efficient, and patient-centered.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button size="lg" className="bg-white text-teal-600 hover:bg-gray-100 px-8 py-6 rounded-xl">
              Get Started Today
            </Button>
            <Button size="lg" className="bg-white/20 backdrop-blur-sm border-2 border-white text-white hover:bg-white hover:text-teal-600 px-8 py-6 rounded-xl transition-all">
              Contact Us
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}