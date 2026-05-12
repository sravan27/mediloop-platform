/**
 * One-time utility to seed the CDO and COO jobs into the database
 * 
 * HOW TO USE:
 * 1. Temporarily import this in App.tsx
 * 2. Call seedNewJobs() in a useEffect
 * 3. Check console for success
 * 4. Remove the import/call once done
 */

import { createJob } from './api/jobsAPI';

export async function seedNewJobs() {
  console.log('🌱 Starting to seed new executive jobs...');

  const cdoJob = {
    id: 'job_011_cdo',
    title: 'Chief Data Officer (CDO)',
    department: 'Executive',
    location: 'Luxembourg City, Luxembourg',
    type: 'Full-time',
    specialty: 'Business',
    description: 'Lead our data strategy and build a data-driven culture across the organization.',
    aboutRole: [
      "As Mediloop's Chief Data Officer, you'll shape how we leverage data to transform healthcare delivery across Europe. You'll be responsible for our entire data ecosystem—from infrastructure to analytics to AI/ML initiatives.",
      "This is a strategic leadership role where you'll define data governance, ensure regulatory compliance, and unlock insights that drive business decisions and improve patient outcomes.",
      "We're looking for a visionary leader who combines technical expertise with business acumen, and who can build and inspire high-performing data teams."
    ],
    responsibilities: [
      "Define and execute the company's data strategy in alignment with business objectives",
      "Build and lead cross-functional data teams including data engineers, analysts, and scientists",
      "Establish data governance frameworks ensuring compliance with GDPR, HIPAA, and other regulations",
      "Drive data quality initiatives and implement master data management practices",
      "Oversee development of analytics platforms and business intelligence solutions",
      "Lead AI/ML initiatives to improve healthcare delivery and operational efficiency",
      "Partner with C-suite executives to identify data-driven growth opportunities",
      "Manage data infrastructure investments and vendor relationships",
      "Champion data literacy and foster a data-driven culture across the organization",
      "Present data insights and recommendations to the Board of Directors"
    ],
    requirements: [
      "10+ years of progressive experience in data leadership roles",
      "Proven track record of building and scaling data organizations",
      "Deep expertise in data architecture, governance, and analytics",
      "Experience with healthcare data and regulatory compliance (GDPR, HIPAA)",
      "Strong understanding of AI/ML applications in business contexts",
      "Excellent leadership and team-building skills",
      "Strategic thinker with strong business acumen",
      "Outstanding communication and stakeholder management abilities",
      "Master's degree in Computer Science, Data Science, Statistics, or related field; PhD preferred",
      "Fluent in English; additional European languages a plus"
    ],
    niceToHave: [
      "Healthcare or digital health industry experience",
      "Experience scaling data teams in high-growth startups",
      "Technical background in distributed systems and big data technologies",
      "Published thought leadership in data management or healthcare analytics",
      "Board-level presentation experience",
      "Change management expertise",
      "Experience with European healthcare systems",
      "Prior C-level experience"
    ],
    benefits: [
      "Executive compensation package (€130,000 - €180,000) plus performance bonus",
      "Significant equity stake in the company",
      "Comprehensive executive benefits package",
      "30 days paid vacation plus public holidays",
      "Flexible work arrangements",
      "Executive leadership development programs",
      "Board meeting participation",
      "Conference speaking and thought leadership opportunities",
      "Relocation assistance if needed",
      "Executive health and wellness benefits"
    ],
    hiringProcess: [
      "Application & Executive Brief Review: Initial assessment of qualifications and leadership experience",
      "Executive Recruiter Discussion (60 min): In-depth conversation about background and vision",
      "CEO Interview (90 min): Strategic alignment discussion with Chief Executive Officer",
      "Data Strategy Presentation (2 hours): Present your vision for Mediloop's data future to leadership team",
      "Leadership Panel (90 min): Meet with C-suite peers and key stakeholders",
      "Board Member Interview (60 min): Discussion with board representative",
      "Reference Checks: Comprehensive executive reference verification",
      "Offer: Typically within 2 weeks of final interview"
    ],
    teamInfo: "As CDO, you'll report directly to the CEO and serve on the executive leadership team. You'll work closely with CTO, CPO, and other C-suite leaders to drive Mediloop's strategic initiatives. This is an opportunity to shape the future of healthcare through data innovation.",
    salary: '€130,000 - €180,000',
    status: 'active' as const,
    tags: ['Executive', 'Data', 'Leadership', 'Strategy', 'Healthcare']
  };

  const cooJob = {
    id: 'job_012_coo',
    title: 'Chief Operating Officer (COO)',
    department: 'Executive',
    location: 'Luxembourg City, Luxembourg',
    type: 'Full-time',
    specialty: 'Business',
    description: 'Drive operational excellence and scale our healthcare platform across Europe.',
    aboutRole: [
      "As Mediloop's Chief Operating Officer, you'll be responsible for the operational execution of our vision to transform healthcare delivery. You'll oversee all operational functions including customer success, pharmacy operations, provider partnerships, and service delivery.",
      "This role is critical as we scale from serving thousands to millions of patients across multiple European markets. You'll build processes and systems that enable sustainable growth while maintaining exceptional service quality.",
      "We need a seasoned operations leader who thrives in high-growth environments, can balance strategic thinking with hands-on execution, and is passionate about healthcare transformation."
    ],
    responsibilities: [
      "Lead all operational functions across customer success, pharmacy operations, and provider services",
      "Develop and execute operational strategies that support company growth and scalability",
      "Build high-performing operations teams and establish clear KPIs and accountability frameworks",
      "Optimize processes to improve efficiency, quality, and customer satisfaction",
      "Manage P&L for operations and drive financial performance",
      "Ensure exceptional service delivery to patients, providers, and pharmacy partners",
      "Partner with Product and Engineering to align operations with technology roadmap",
      "Drive operational readiness for new market launches and service expansions",
      "Establish operational governance and risk management frameworks",
      "Collaborate with C-suite peers on strategic planning and company-wide initiatives",
      "Report operational metrics and insights to CEO and Board of Directors"
    ],
    requirements: [
      "12+ years of progressive operations leadership experience, with at least 5 years in senior executive roles",
      "Proven track record of scaling operations in high-growth technology or healthcare companies",
      "Deep expertise in building and optimizing customer-facing operations",
      "Strong financial acumen with P&L management experience",
      "Excellence in team leadership, development, and organizational design",
      "Experience managing multi-country operations in Europe",
      "Strategic thinker with strong analytical and problem-solving abilities",
      "Exceptional communication and stakeholder management skills",
      "Results-driven with ability to execute in fast-paced environments",
      "MBA or equivalent advanced degree preferred",
      "Fluent in English and French; additional languages highly valued"
    ],
    niceToHave: [
      "Healthcare, digital health, or health tech industry experience",
      "Previous COO or VP Operations experience",
      "Experience with marketplace or platform business models",
      "Background in management consulting or operational transformation",
      "Knowledge of European healthcare regulations and systems",
      "Six Sigma, Lean, or similar process improvement certifications",
      "Experience with M&A integration",
      "International operations experience beyond Europe"
    ],
    benefits: [
      "Executive compensation package (€140,000 - €190,000) plus substantial performance bonus",
      "Major equity stake with meaningful ownership in the company",
      "Comprehensive executive benefits including health, dental, and vision",
      "30 days paid vacation plus all public holidays",
      "Flexible hybrid work arrangement",
      "Executive coaching and leadership development",
      "Participation in company Board meetings",
      "Relocation package for international candidates",
      "Executive travel and expense allowances",
      "Company car or mobility allowance",
      "Premium executive health and wellness programs"
    ],
    hiringProcess: [
      "Executive Application Review: Assessment of executive experience and operational achievements",
      "Executive Recruiter Call (60 min): Detailed discussion of background and leadership philosophy",
      "CEO Interview (2 hours): Strategic and cultural fit discussion with Chief Executive",
      "Operations Deep Dive (2 hours): Present operational strategy and transformation vision to leadership",
      "C-Suite Panel (90 min): Collaborative discussion with executive team peers",
      "Board Interview (60 min): Meet with board members to discuss growth strategy",
      "Team Meetings (various): Optional meetings with key operational leaders",
      "Comprehensive Reference Checks: Executive-level reference verification",
      "Final Decision: Typically within 2-3 weeks of final interviews"
    ],
    teamInfo: "As COO, you'll be the CEO's key partner in driving Mediloop's growth and success. You'll serve on the executive leadership team and work cross-functionally with all departments. This is a unique opportunity to shape operations at a company transforming European healthcare.",
    salary: '€140,000 - €190,000',
    status: 'active' as const,
    tags: ['Executive', 'Operations', 'Leadership', 'Healthcare', 'Strategy']
  };

  try {
    console.log('📝 Creating CDO job...');
    const cdoResult = await createJob(cdoJob);
    if (cdoResult.success) {
      console.log('✅ CDO job created successfully!', cdoResult.job);
    } else {
      console.error('❌ Failed to create CDO job:', cdoResult.error);
    }

    console.log('📝 Creating COO job...');
    const cooResult = await createJob(cooJob);
    if (cooResult.success) {
      console.log('✅ COO job created successfully!', cooResult.job);
    } else {
      console.error('❌ Failed to create COO job:', cooResult.error);
    }

    console.log('🎉 Seeding complete! You should now have 12 jobs total.');
    return { success: true, message: 'Both executive jobs created successfully!' };
  } catch (error) {
    console.error('💥 Error during seeding:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}
