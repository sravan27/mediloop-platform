/**
 * Job Seeding Utility
 * 
 * This script seeds all hardcoded jobs from CareersPage and JobDetailsPage into the Supabase database.
 * Run this once to populate the database with initial job data.
 * 
 * Usage: Call seedJobsToDatabase() function
 */

import { projectId, publicAnonKey } from './supabase/info';

export interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  type: string;
  specialty: string;
  description: string;
  aboutRole?: string[];
  responsibilities?: string[];
  requirements?: string[];
  niceToHave?: string[];
  benefits?: string[];
  hiringProcess?: string[];
  teamInfo?: string;
  salary: string;
  status?: 'active' | 'paused' | 'closed';
  tags?: string[];
}

// All jobs with complete data from JobDetailsPage.tsx
export const SEED_JOBS: Omit<Job, 'id'>[] = [
  {
    title: "Senior Full Stack Developer",
    department: "Engineering",
    location: "Luxembourg City, Luxembourg",
    type: "Full-time",
    specialty: "Engineering",
    salary: "€70,000 - €90,000",
    description: "Join our engineering team to build the future of digital healthcare with cutting-edge technologies.",
    aboutRole: [
      "As a Senior Full Stack Developer at Mediloop, you'll be at the forefront of transforming healthcare delivery across Europe. You'll work on our core platform that connects patients, healthcare providers, and pharmacies, making healthcare more accessible and efficient.",
      "This role offers the unique opportunity to impact millions of lives by building solutions that streamline prescription management, enable teleconsultations, and facilitate medication delivery. You'll work with modern technologies and collaborate with a passionate team dedicated to innovation in healthcare.",
      "We're looking for someone who thrives in a fast-paced environment, has a strong technical background, and is passionate about using technology to solve real-world problems in healthcare."
    ],
    responsibilities: [
      "Design and develop full-stack features for our healthcare platform using React, Node.js, and modern cloud technologies",
      "Architect scalable, secure, and HIPAA-compliant solutions that handle sensitive healthcare data",
      "Collaborate with product managers, designers, and other engineers to deliver high-quality features",
      "Write clean, maintainable code with comprehensive test coverage",
      "Mentor junior developers and conduct code reviews to maintain high code quality standards",
      "Participate in technical planning and contribute to architectural decisions",
      "Optimize application performance and ensure excellent user experience across devices",
      "Stay current with emerging technologies and propose innovative solutions to technical challenges"
    ],
    requirements: [
      "5+ years of professional software development experience",
      "Strong proficiency in React, TypeScript, and modern JavaScript",
      "Extensive experience with Node.js and RESTful API development",
      "Solid understanding of database design (PostgreSQL, MongoDB)",
      "Experience with cloud platforms (AWS, Azure, or GCP)",
      "Knowledge of healthcare compliance standards (HIPAA, GDPR) is a plus",
      "Strong problem-solving skills and attention to detail",
      "Excellent communication skills in English; French or German is a plus",
      "Bachelor's degree in Computer Science or equivalent practical experience"
    ],
    niceToHave: [
      "Experience in the healthcare or medical technology industry",
      "Familiarity with telemedicine platforms or health information systems",
      "Knowledge of HL7, FHIR, or other healthcare data standards",
      "Experience with microservices architecture and containerization (Docker, Kubernetes)",
      "Contributions to open-source projects",
      "Experience with GraphQL and modern state management libraries",
      "Understanding of DevOps practices and CI/CD pipelines"
    ],
    benefits: [
      "Competitive salary (€70,000 - €90,000) with annual performance reviews",
      "Comprehensive health insurance coverage for you and your family",
      "30 days of paid vacation plus Luxembourg public holidays",
      "Flexible working hours and remote work options (hybrid model)",
      "Professional development budget for courses, conferences, and certifications",
      "Modern office space in Luxembourg City with excellent amenities",
      "Latest tech equipment (MacBook Pro, additional monitors, etc.)",
      "Stock options and employee equity program",
      "Wellness programs including gym membership",
      "Team building activities and company retreats",
      "Relocation assistance for international candidates",
      "Parental leave and family-friendly policies"
    ],
    hiringProcess: [
      "Application Review: Our recruiting team will review your application within 5 business days",
      "Initial Call (30 min): Brief conversation with our recruiter to discuss your background and interest",
      "Technical Assessment (90 min): Coding challenge to demonstrate your problem-solving abilities",
      "Technical Interview (60 min): Deep dive into your technical experience with our engineering team",
      "System Design Interview (60 min): Discussion of architecture and design principles",
      "Team Fit Interview (45 min): Meet potential teammates and learn about our culture",
      "Offer: We aim to make a decision within 1 week of final interviews"
    ],
    teamInfo: "You'll be joining a team of 15 talented engineers working on various aspects of our platform. Our engineering culture values collaboration, continuous learning, and innovation. We practice agile development with 2-week sprints, maintain high code quality standards, and encourage experimentation with new technologies.",
    status: "active",
    tags: ["Engineering", "Full-Stack", "React", "Node.js", "Healthcare"]
  },
  {
    title: "Product Manager - Patient Experience",
    department: "Product",
    location: "Luxembourg City, Luxembourg",
    type: "Full-time",
    specialty: "Product",
    salary: "€60,000 - €80,000",
    description: "Lead the development of patient-facing features and define the roadmap for our mobile and web applications.",
    aboutRole: [
      "As the Product Manager for Patient Experience, you'll be responsible for shaping how millions of patients interact with Mediloop. This is a critical role where you'll define and execute the product strategy for our patient-facing applications.",
      "You'll work at the intersection of healthcare, technology, and user experience, making complex medical services simple and accessible. Your decisions will directly impact patient satisfaction and health outcomes.",
      "This role requires someone who is deeply empathetic to user needs, data-driven in decision-making, and passionate about improving healthcare access through technology."
    ],
    responsibilities: [
      "Define and own the product roadmap for patient-facing features across web and mobile platforms",
      "Conduct user research and analyze data to identify opportunities for improving patient experience",
      "Work closely with design and engineering teams to deliver high-quality features on schedule",
      "Develop detailed product requirements and user stories that guide development",
      "Collaborate with stakeholders across the organization including clinical, operations, and business teams",
      "Monitor product metrics and KPIs to measure success and identify areas for improvement",
      "Gather and prioritize feedback from patients, support teams, and other stakeholders",
      "Present product strategies and updates to executive leadership",
      "Stay informed about industry trends and competitive landscape in digital health"
    ],
    requirements: [
      "3+ years of product management experience, preferably in consumer-facing digital products",
      "Proven track record of launching successful products from conception to launch",
      "Strong analytical skills with experience using data to drive product decisions",
      "Excellent communication and stakeholder management abilities",
      "User-centric mindset with experience in UX research and design thinking",
      "Ability to work effectively in a fast-paced, dynamic environment",
      "Bachelor's degree in business, computer science, or related field",
      "Fluent in English; additional European languages are a plus"
    ],
    niceToHave: [
      "Healthcare industry experience or strong interest in digital health",
      "MBA or advanced degree",
      "Experience with mobile product development (iOS/Android)",
      "Familiarity with agile development methodologies",
      "Technical background or ability to work closely with engineering teams",
      "Experience with A/B testing and experimentation frameworks",
      "Knowledge of healthcare regulations and compliance requirements"
    ],
    benefits: [
      "Competitive salary (€60,000 - €80,000) with performance bonuses",
      "Comprehensive health, dental, and vision insurance",
      "25 days paid vacation plus public holidays",
      "Flexible hybrid work arrangement",
      "Professional development and conference attendance budget",
      "Stock options in a fast-growing company",
      "Modern office in Luxembourg City center",
      "Wellness and fitness benefits",
      "Collaborative and innovative work environment",
      "Impact on millions of patients across Europe"
    ],
    hiringProcess: [
      "Application Review: We'll review your application and portfolio within 5 business days",
      "Recruiter Call (30 min): Initial conversation about your background and career goals",
      "Product Case Study (take-home): Practical exercise to demonstrate your PM skills",
      "Case Presentation (60 min): Present your case study to the product team",
      "Stakeholder Interview (45 min): Meet with cross-functional partners (engineering, design)",
      "Leadership Interview (45 min): Discussion with VP of Product and other leaders",
      "Decision: We aim to complete the process within 2-3 weeks"
    ],
    teamInfo: "Our product team consists of 8 product managers working on different areas of the platform. We collaborate closely with design, engineering, and clinical teams. We value user empathy, data-driven decision making, and continuous learning.",
    status: "active",
    tags: ["Product", "Patient Experience", "Healthcare", "Digital Health"]
  },
  {
    title: "Medical Partnership Manager",
    department: "Business Development",
    location: "Paris, France",
    type: "Full-time",
    specialty: "Business",
    salary: "€55,000 - €75,000",
    description: "Build and maintain strategic relationships with healthcare providers, hospitals, and clinics across France.",
    aboutRole: [
      "As our Medical Partnership Manager in France, you'll be instrumental in expanding Mediloop's network of healthcare providers. You'll establish and nurture relationships with physicians, specialists, hospitals, and clinics to bring our innovative platform to more patients.",
      "This role combines business development, account management, and healthcare expertise. You'll need to understand both the clinical and business aspects of healthcare delivery to effectively communicate Mediloop's value proposition.",
      "You'll be working in one of our key European markets, helping to shape how healthcare is delivered in France. This is an opportunity to make a real difference in healthcare accessibility while building a thriving business."
    ],
    responsibilities: [
      "Identify and engage potential healthcare provider partners across France",
      "Build and maintain strong relationships with physicians, clinics, and hospitals",
      "Present Mediloop's platform and value proposition to medical professionals and administrators",
      "Negotiate partnership agreements and manage contract execution",
      "Collaborate with product and clinical teams to address partner needs and feedback",
      "Achieve quarterly targets for new provider onboarding and engagement",
      "Organize educational events and webinars for healthcare providers",
      "Monitor partner satisfaction and work to resolve any issues promptly",
      "Provide market insights and feedback to inform product development and strategy"
    ],
    requirements: [
      "Experience in the healthcare industry (medical sales, hospital administration, or related field)",
      "Proven track record in business development or account management",
      "Fluent in French and English (written and spoken)",
      "Strong interpersonal and relationship-building skills",
      "Excellent presentation and negotiation abilities",
      "Understanding of the French healthcare system and regulations",
      "Self-motivated with ability to work independently",
      "Willingness to travel within France (approximately 30-40%)",
      "Bachelor's degree in business, healthcare administration, or related field"
    ],
    niceToHave: [
      "Medical or clinical background (nursing, pharmacy, or medical degree)",
      "Experience with telemedicine or digital health platforms",
      "Existing network of healthcare provider contacts in France",
      "Knowledge of healthcare compliance and regulatory requirements",
      "CRM software proficiency (Salesforce, HubSpot)",
      "Additional European language skills",
      "MBA or advanced degree in healthcare management"
    ],
    benefits: [
      "Competitive base salary (€55,000 - €75,000) plus commission structure",
      "Performance bonuses based on partnership goals",
      "Comprehensive health insurance",
      "Company car or transportation allowance",
      "Mobile phone and laptop provided",
      "25 days paid vacation",
      "Flexible working arrangements",
      "Professional development opportunities",
      "Travel expense reimbursement",
      "Stock options",
      "Dynamic and mission-driven team environment"
    ],
    hiringProcess: [
      "Application Review: Review within 5 business days",
      "Phone Screen (30 min): Initial conversation with HR",
      "First Interview (60 min): Meet with Business Development Director",
      "Case Presentation (45 min): Present a partnership strategy scenario",
      "Team Interview (60 min): Meet potential colleagues and cross-functional partners",
      "Final Interview (30 min): Discussion with Country Manager or VP",
      "Offer: Decision typically within 1 week of final interview"
    ],
    teamInfo: "You'll join our France business development team and work closely with colleagues across Europe. Our BD team is collaborative, target-driven, and passionate about expanding healthcare access. We hold regular team meetings to share best practices and support each other's success.",
    status: "active",
    tags: ["Business Development", "Healthcare", "France", "Partnerships"]
  },
  {
    title: "UX/UI Designer",
    department: "Design",
    location: "Remote",
    type: "Full-time",
    specialty: "Design",
    salary: "€50,000 - €70,000",
    description: "Create beautiful and intuitive interfaces that make healthcare accessible to everyone.",
    aboutRole: [
      "As a UX/UI Designer at Mediloop, you'll craft experiences that make healthcare simple, accessible, and delightful for millions of users. Your work will span patient applications, provider dashboards, and admin tools.",
      "Healthcare can be complex and intimidating. Your mission is to design interfaces that reduce friction, build trust, and empower users to manage their health confidently. Every design decision you make can improve someone's healthcare experience.",
      "We're looking for a designer who combines aesthetic excellence with deep empathy for users, especially those who may be vulnerable, elderly, or facing health challenges."
    ],
    responsibilities: [
      "Design user interfaces for web and mobile applications that are beautiful, intuitive, and accessible",
      "Conduct user research to understand patient and provider needs, pain points, and behaviors",
      "Create wireframes, prototypes, and high-fidelity designs using Figma",
      "Develop and maintain design systems and component libraries",
      "Collaborate closely with product managers and engineers throughout the development process",
      "Conduct usability testing and iterate designs based on feedback and data",
      "Ensure designs meet accessibility standards (WCAG 2.1 AA)",
      "Present design concepts and rationale to stakeholders",
      "Stay current with design trends, tools, and best practices in healthcare UX"
    ],
    requirements: [
      "3+ years of professional UX/UI design experience",
      "Expert proficiency in Figma",
      "Strong portfolio demonstrating user-centered design process and visual design skills",
      "Experience with responsive web design and mobile app design (iOS/Android)",
      "Solid understanding of UX principles, design thinking, and user research methods",
      "Knowledge of HTML/CSS basics and ability to collaborate effectively with developers",
      "Excellent communication and presentation skills",
      "Attention to detail and commitment to pixel-perfect execution",
      "English proficiency; additional languages are a plus"
    ],
    niceToHave: [
      "Healthcare or medical technology industry experience",
      "Experience designing for accessibility and diverse user populations",
      "Motion design and micro-interaction skills",
      "Illustration capabilities",
      "Familiarity with design system development",
      "Experience with user testing tools (UserTesting, Hotjar, etc.)",
      "Basic understanding of frontend development",
      "Contributions to design communities or open-source design projects"
    ],
    benefits: [
      "Competitive salary (€50,000 - €70,000)",
      "Fully remote position with flexibility to work from anywhere in Europe",
      "Latest design tools and software provided",
      "MacBook Pro and additional equipment",
      "25 days paid vacation",
      "Health insurance",
      "Professional development budget for conferences and courses",
      "Home office setup allowance",
      "Stock options",
      "Regular team meetups and annual company retreats",
      "Collaborative and creative team culture"
    ],
    hiringProcess: [
      "Application & Portfolio Review: We'll review your work within 5 days",
      "Recruiter Call (30 min): Brief introduction and background discussion",
      "Design Challenge (take-home): Practical exercise to demonstrate your skills",
      "Portfolio Presentation (90 min): Present your portfolio and design challenge to the team",
      "Team Interview (45 min): Meet designers and cross-functional partners",
      "Final Interview (30 min): Chat with Design Director",
      "Offer: Typically within 1 week after final interview"
    ],
    teamInfo: "Our design team of 6 talented designers works on all aspects of the Mediloop experience. We value collaboration, continuous learning, and user advocacy. We hold weekly design critiques, share inspiration, and support each other's growth.",
    status: "active",
    tags: ["Design", "UX", "UI", "Figma", "Remote"]
  },
  {
    title: "Customer Success Manager",
    department: "Customer Success",
    location: "Luxembourg City, Luxembourg",
    type: "Full-time",
    specialty: "Customer Success",
    salary: "€45,000 - €60,000",
    description: "Ensure our healthcare partners and patients have an exceptional experience with Mediloop.",
    aboutRole: [
      "As a Customer Success Manager, you'll be the primary point of contact for our healthcare partners and key accounts. Your mission is to ensure they derive maximum value from Mediloop, leading to high satisfaction and retention.",
      "You'll work with doctors, pharmacists, and healthcare administrators to help them successfully integrate Mediloop into their workflows. This requires both technical understanding and excellent interpersonal skills.",
      "This role is perfect for someone who loves building relationships, solving problems, and seeing the direct impact of their work on customer satisfaction and business growth."
    ],
    responsibilities: [
      "Manage relationships with healthcare provider partners and enterprise accounts",
      "Onboard new partners and ensure successful platform adoption",
      "Conduct regular check-ins and business reviews with key accounts",
      "Identify opportunities for account expansion and upselling",
      "Resolve customer issues and coordinate with internal teams for solutions",
      "Gather customer feedback and communicate insights to product and engineering teams",
      "Create and deliver training materials and webinars for partners",
      "Monitor account health metrics and proactively address risks",
      "Achieve retention and satisfaction targets for your portfolio"
    ],
    requirements: [
      "2+ years of customer success, account management, or related experience",
      "Excellent communication and interpersonal skills",
      "Strong problem-solving abilities and customer-centric mindset",
      "Ability to explain technical concepts to non-technical audiences",
      "Organizational skills and ability to manage multiple accounts simultaneously",
      "Proficiency with CRM systems and customer success tools",
      "Fluent in English; additional European languages highly preferred",
      "Bachelor's degree in business or related field"
    ],
    niceToHave: [
      "Healthcare industry experience or knowledge",
      "Technical background or ability to understand software products",
      "Experience with SaaS or platform businesses",
      "Data analysis skills and comfort with metrics",
      "Multilingual (French, German, Italian)",
      "Project management experience",
      "Previous experience in a fast-paced startup environment"
    ],
    benefits: [
      "Competitive salary (€45,000 - €60,000) with performance bonuses",
      "Health insurance coverage",
      "25 days paid vacation",
      "Hybrid work model (office/remote flexibility)",
      "Professional development opportunities",
      "Modern Luxembourg City office",
      "Stock options",
      "Team lunches and activities",
      "Supportive and collaborative team environment",
      "Opportunity to make real impact in healthcare"
    ],
    hiringProcess: [
      "Application Review: Response within 5 business days",
      "Phone Screen (30 min): Initial conversation with recruiting",
      "First Interview (60 min): Meet with CS Team Lead",
      "Role-play Exercise (45 min): Customer scenario simulation",
      "Team Interview (45 min): Meet team members",
      "Final Interview (30 min): Discussion with Director of Customer Success",
      "Offer: Typically within 1 week"
    ],
    teamInfo: "Our Customer Success team of 10 professionals is dedicated to partner satisfaction and success. We support each other, share best practices, and celebrate wins together. You'll have opportunities to grow and take on increasing responsibilities.",
    status: "active",
    tags: ["Customer Success", "Account Management", "Healthcare", "B2B"]
  },
  {
    title: "Data Scientist - Healthcare AI",
    department: "Data & AI",
    location: "Luxembourg City, Luxembourg",
    type: "Full-time",
    specialty: "Engineering",
    salary: "€75,000 - €95,000",
    description: "Develop AI models to assist healthcare providers with diagnostics and patient recommendations.",
    aboutRole: [
      "Join our AI team to build the next generation of healthcare intelligence. You'll develop machine learning models that help providers make better decisions, predict patient needs, and optimize healthcare delivery.",
      "This is a unique opportunity to apply cutting-edge AI to real-world healthcare challenges. Your work will directly impact patient outcomes and the efficiency of healthcare systems.",
      "We're looking for someone with strong ML fundamentals, healthcare domain interest, and a commitment to building ethical, transparent AI systems."
    ],
    responsibilities: [
      "Develop and deploy machine learning models for healthcare applications",
      "Analyze large-scale healthcare datasets to extract actionable insights",
      "Collaborate with clinical advisors to ensure medical validity of AI solutions",
      "Design and conduct experiments to validate model performance",
      "Build data pipelines and infrastructure for ML workflows",
      "Monitor model performance in production and implement improvements",
      "Ensure AI systems comply with healthcare regulations and ethical guidelines",
      "Document methodologies and communicate findings to technical and non-technical audiences",
      "Stay current with latest advances in healthcare AI and machine learning"
    ],
    requirements: [
      "PhD or Master's degree in Computer Science, Statistics, Data Science, or related field",
      "3+ years of experience developing and deploying ML models in production",
      "Strong programming skills in Python and ML frameworks (TensorFlow, PyTorch, scikit-learn)",
      "Experience with statistical modeling, A/B testing, and experimental design",
      "Proficiency with SQL and big data technologies",
      "Understanding of healthcare data types and challenges",
      "Strong communication skills and ability to work cross-functionally",
      "Commitment to responsible AI development"
    ],
    niceToHave: [
      "Healthcare or medical informatics background",
      "Experience with clinical data standards (HL7, FHIR)",
      "Knowledge of NLP for medical text analysis",
      "Computer vision experience for medical imaging",
      "Publications in ML or healthcare conferences/journals",
      "Experience with MLOps and model deployment pipelines",
      "Familiarity with healthcare compliance (HIPAA, GDPR)",
      "Cloud platform expertise (AWS SageMaker, Azure ML, GCP AI)"
    ],
    benefits: [
      "Competitive salary (€75,000 - €95,000) commensurate with experience",
      "Comprehensive health insurance",
      "30 days paid vacation",
      "Flexible work arrangements (hybrid)",
      "Access to GPUs and cloud computing resources",
      "Conference and research publication support",
      "Professional development budget",
      "Stock options",
      "Modern office with collaborative spaces",
      "Work on meaningful healthcare challenges",
      "Collaborative research environment"
    ],
    hiringProcess: [
      "Application Review: We'll review your CV and publications",
      "Initial Call (30 min): Discussion of background and research interests",
      "Technical Assessment (take-home): ML problem-solving exercise",
      "Technical Interview (90 min): Deep dive on ML experience and methodology",
      "Presentation (60 min): Present past work or assessment to the team",
      "Team Fit (45 min): Meet the AI team and cross-functional partners",
      "Offer: Decision within 1 week of final interview"
    ],
    teamInfo: "Our AI team includes 8 data scientists and ML engineers working on diverse healthcare AI applications. We value scientific rigor, ethical AI development, and real-world impact. We publish research, attend conferences, and continuously push the boundaries of healthcare AI.",
    status: "active",
    tags: ["Data Science", "AI", "Machine Learning", "Healthcare", "Python"]
  },
  {
    title: "Pharmacy Operations Specialist",
    department: "Operations",
    location: "Paris, France",
    type: "Full-time",
    specialty: "Operations",
    salary: "€45,000 - €65,000",
    description: "Work with pharmacy partners to optimize prescription fulfillment and delivery processes.",
    aboutRole: [
      "As a Pharmacy Operations Specialist, you'll be the key liaison between Mediloop and our pharmacy partners across France. Your role is crucial in ensuring smooth prescription fulfillment and timely delivery to patients.",
      "You'll combine your pharmacy knowledge with operational excellence to create efficient workflows that benefit both pharmacies and patients. This role offers direct impact on healthcare accessibility."
    ],
    responsibilities: [
      "Coordinate with pharmacy partners to optimize prescription processing workflows",
      "Monitor and improve fulfillment times and delivery efficiency",
      "Resolve operational issues and escalate when necessary",
      "Train pharmacy staff on Mediloop platform usage",
      "Analyze operational metrics and identify improvement opportunities",
      "Ensure compliance with pharmaceutical regulations",
      "Manage inventory and supply chain coordination"
    ],
    requirements: [
      "Pharmacy degree or pharmacy technician certification",
      "2+ years experience in pharmacy operations",
      "Understanding of pharmaceutical regulations in France",
      "Fluent in French and English",
      "Strong organizational and problem-solving skills",
      "Process improvement mindset",
      "Excellent communication abilities"
    ],
    niceToHave: [
      "Experience with pharmacy management systems",
      "Lean or Six Sigma certification",
      "Supply chain management background",
      "Knowledge of healthcare logistics"
    ],
    benefits: [
      "Competitive salary (€45,000 - €65,000)",
      "Health insurance",
      "25 days vacation",
      "Hybrid work model",
      "Professional development budget",
      "Stock options",
      "Career growth opportunities"
    ],
    hiringProcess: [
      "Application Review (5 days)",
      "Phone Screen (30 min)",
      "Operations Interview (60 min)",
      "Case Study Discussion (45 min)",
      "Final Interview (30 min)",
      "Offer (within 1 week)"
    ],
    teamInfo: "Join our operations team focused on delivering excellence in pharmacy services. We work collaboratively to solve problems and improve processes daily.",
    status: "active",
    tags: ["Operations", "Pharmacy", "Healthcare", "France"]
  },
  {
    title: "DevOps Engineer",
    department: "Engineering",
    location: "Remote",
    type: "Full-time",
    specialty: "Engineering",
    salary: "€65,000 - €85,000",
    description: "Build and maintain infrastructure ensuring 99.99% uptime for critical healthcare services.",
    aboutRole: [
      "As a DevOps Engineer at Mediloop, you'll architect and maintain the infrastructure that powers healthcare delivery for millions. System reliability isn't just a metric—it directly impacts patient care.",
      "You'll work with modern cloud technologies, automation tools, and monitoring systems to ensure our platform is always available when patients and providers need it most."
    ],
    responsibilities: [
      "Design and maintain CI/CD pipelines",
      "Manage cloud infrastructure (AWS/Azure)",
      "Implement monitoring and alerting systems",
      "Ensure security and compliance standards",
      "Automate deployment and scaling processes",
      "Respond to and resolve production incidents",
      "Optimize infrastructure costs",
      "Collaborate with development teams on architecture"
    ],
    requirements: [
      "4+ years DevOps or SRE experience",
      "Strong experience with AWS or Azure",
      "Proficiency in Infrastructure as Code (Terraform, CloudFormation)",
      "Container orchestration (Docker, Kubernetes)",
      "CI/CD tools expertise (Jenkins, GitLab CI, GitHub Actions)",
      "Scripting skills (Python, Bash)",
      "Understanding of healthcare compliance requirements"
    ],
    niceToHave: [
      "HIPAA/GDPR compliance experience",
      "Monitoring tools (Datadog, New Relic, Prometheus)",
      "Database administration",
      "Security certifications",
      "Multi-cloud experience"
    ],
    benefits: [
      "Competitive salary (€65,000 - €85,000)",
      "Fully remote position",
      "Latest equipment provided",
      "25 days vacation",
      "Health insurance",
      "Learning budget for certifications",
      "Stock options",
      "On-call compensation"
    ],
    hiringProcess: [
      "Application Review",
      "Technical Screen (45 min)",
      "Infrastructure Design Interview (90 min)",
      "System Design Discussion (60 min)",
      "Team Interview (45 min)",
      "Offer"
    ],
    teamInfo: "Our DevOps team of 6 engineers maintains infrastructure serving millions of requests daily. We value automation, reliability, and continuous improvement.",
    status: "active",
    tags: ["DevOps", "Cloud", "AWS", "Kubernetes", "Remote"]
  },
  {
    title: "Marketing Manager - Digital Health",
    department: "Marketing",
    location: "Luxembourg City, Luxembourg",
    type: "Full-time",
    specialty: "Marketing",
    salary: "€55,000 - €75,000",
    description: "Lead marketing efforts to reach patients and healthcare providers across Europe.",
    aboutRole: [
      "As Marketing Manager for Digital Health, you'll shape how millions discover and engage with Mediloop. You'll develop and execute multi-channel campaigns that educate, engage, and convert.",
      "This role requires creativity, data-driven thinking, and deep understanding of both B2C (patients) and B2B (providers) marketing in healthcare."
    ],
    responsibilities: [
      "Develop and execute comprehensive marketing strategies",
      "Manage multi-channel campaigns (digital, content, email, social)",
      "Oversee brand positioning and messaging",
      "Analyze campaign performance and optimize ROI",
      "Collaborate with product, sales, and clinical teams",
      "Manage marketing budget and vendor relationships",
      "Lead content creation and thought leadership initiatives",
      "Drive patient and provider acquisition"
    ],
    requirements: [
      "5+ years marketing experience, preferably in digital health or healthcare",
      "Proven track record of successful multi-channel campaigns",
      "Strong analytical skills and data-driven mindset",
      "Experience with marketing automation tools",
      "Excellent communication and leadership abilities",
      "Knowledge of healthcare marketing regulations",
      "Fluent in English; French or German a plus"
    ],
    niceToHave: [
      "Healthcare industry background",
      "B2B and B2C marketing experience",
      "SEO/SEM expertise",
      "Growth marketing experience",
      "Brand management background"
    ],
    benefits: [
      "Competitive salary (€55,000 - €75,000) plus bonuses",
      "Health insurance",
      "25 days vacation",
      "Hybrid work",
      "Professional development budget",
      "Stock options",
      "Creative and collaborative environment"
    ],
    hiringProcess: [
      "Application Review",
      "Recruiter Call (30 min)",
      "Marketing Case Study (take-home)",
      "Presentation (60 min)",
      "Team Interview (45 min)",
      "Leadership Interview (30 min)",
      "Offer"
    ],
    teamInfo: "Our marketing team of 7 professionals drives growth through creative, data-informed campaigns. We value experimentation, creativity, and measurable impact.",
    status: "active",
    tags: ["Marketing", "Digital Health", "B2B", "B2C", "Healthcare"]
  },
  {
    title: "Compliance & Regulatory Specialist",
    department: "Legal & Compliance",
    location: "Luxembourg City, Luxembourg",
    type: "Full-time",
    specialty: "Legal",
    salary: "€60,000 - €80,000",
    description: "Ensure Mediloop meets healthcare regulations across our operating countries.",
    aboutRole: [
      "As our Compliance & Regulatory Specialist, you'll be responsible for ensuring Mediloop operates within the complex regulatory framework of European healthcare. Your work protects both our users and our business.",
      "This role requires deep knowledge of healthcare regulations, attention to detail, and ability to translate legal requirements into practical business processes."
    ],
    responsibilities: [
      "Monitor and ensure compliance with healthcare regulations (GDPR, HIPAA-equivalent, local laws)",
      "Develop and maintain compliance policies and procedures",
      "Conduct regular compliance audits and risk assessments",
      "Provide regulatory guidance to product and business teams",
      "Manage relationships with regulatory authorities",
      "Oversee data protection and privacy practices",
      "Train staff on compliance requirements",
      "Respond to regulatory inquiries and incidents"
    ],
    requirements: [
      "Law degree or equivalent qualification in compliance/regulatory affairs",
      "3+ years experience in healthcare compliance or regulatory role",
      "Deep knowledge of GDPR and healthcare data protection",
      "Understanding of medical device and digital health regulations",
      "Excellent analytical and problem-solving skills",
      "Strong communication abilities",
      "Fluent in English and French; German a plus"
    ],
    niceToHave: [
      "Professional certification (CIPP, CRCM)",
      "Experience with health data exchanges",
      "Knowledge of multiple European regulatory frameworks",
      "Legal technology experience"
    ],
    benefits: [
      "Competitive salary (€60,000 - €80,000)",
      "Comprehensive health insurance",
      "25 days vacation",
      "Professional development and certification support",
      "Hybrid work model",
      "Stock options"
    ],
    hiringProcess: [
      "Application Review",
      "Phone Screen (30 min)",
      "Compliance Case Study (60 min)",
      "Technical Interview (60 min)",
      "Leadership Interview (30 min)",
      "Offer"
    ],
    teamInfo: "Our compliance team ensures Mediloop maintains the highest standards of regulatory adherence across Europe. We work cross-functionally to embed compliance into everything we do.",
    status: "active",
    tags: ["Compliance", "Regulatory", "GDPR", "Healthcare", "Legal"]
  }
];

/**
 * Seeds jobs to the Supabase database via the API
 */
export async function seedJobsToDatabase(): Promise<{ success: boolean; message: string; results?: any[] }> {
  try {
    const results = [];
    let successCount = 0;
    let failCount = 0;

    console.log(`🌱 Starting to seed ${SEED_JOBS.length} jobs to database...`);

    for (let i = 0; i < SEED_JOBS.length; i++) {
      const jobData = SEED_JOBS[i];
      
      try {
        const response = await fetch(
          `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/jobs`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${publicAnonKey}`
            },
            body: JSON.stringify(jobData)
          }
        );

        const result = await response.json();

        if (result.success) {
          successCount++;
          console.log(`✅ [${i + 1}/${SEED_JOBS.length}] Created: ${jobData.title}`);
          results.push({ success: true, job: result.job });
        } else {
          failCount++;
          console.error(`❌ [${i + 1}/${SEED_JOBS.length}] Failed: ${jobData.title}`, result.error);
          results.push({ success: false, error: result.error, title: jobData.title });
        }
      } catch (error) {
        failCount++;
        console.error(`❌ [${i + 1}/${SEED_JOBS.length}] Error seeding ${jobData.title}:`, error);
        results.push({ success: false, error: error instanceof Error ? error.message : 'Unknown error', title: jobData.title });
      }

      // Small delay to avoid overwhelming the server
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    const message = `✨ Seeding complete! Success: ${successCount}, Failed: ${failCount}`;
    console.log(message);
    
    return {
      success: failCount === 0,
      message,
      results
    };
  } catch (error) {
    const errorMessage = `Failed to seed jobs: ${error instanceof Error ? error.message : 'Unknown error'}`;
    console.error('❌', errorMessage);
    return {
      success: false,
      message: errorMessage
    };
  }
}
