import { createClient } from 'jsr:@supabase/supabase-js@2';
import * as kv from './kv_store.tsx';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

export interface Article {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  author: string;
  authorRole: string;
  authorImage: string;
  category: string;
  readTime: string;
  publishedDate: string;
  image: string;
  tags: string[];
  featured: boolean;
  likes?: number;
  averageRating?: number;
  totalRatings?: number;
}

export interface Comment {
  id: string;
  articleId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

// Initialize articles in KV store if not exists
export async function initializeArticles() {
  const existing = await kv.get('articles_initialized');
  if (existing) {
    console.log('Articles already initialized');
    return;
  }

  const articles: Article[] = generateArticles();
  
  // Store each article
  const promises = articles.map((article, index) => 
    kv.set(`article_${article.id}`, article)
  );
  
  // Store article IDs list
  const articleIds = articles.map(a => a.id);
  promises.push(kv.set('article_ids', articleIds));
  promises.push(kv.set('articles_initialized', true));
  
  await Promise.all(promises);
  console.log(`Initialized ${articles.length} articles`);
}

// Generate 100+ comprehensive health articles
function generateArticles(): Article[] {
  const articles: Article[] = [];
  
  // Categories with article counts
  const categories = [
    { name: 'Mental Health', count: 15, topics: [
      'Managing Anxiety in Daily Life',
      'Depression: Signs and Support',
      'Stress Management Techniques',
      'Mindfulness and Meditation Benefits',
      'Work-Life Balance Strategies',
      'Sleep and Mental Health Connection',
      'Social Media Impact on Mental Wellness',
      'Therapy Options and When to Seek Help',
      'Building Resilience and Coping Skills',
      'Understanding PTSD and Treatment',
      'Seasonal Affective Disorder (SAD)',
      'Mental Health in the Workplace',
      'Supporting Loved Ones with Mental Illness',
      'Breaking the Stigma Around Mental Health',
      'Self-Care Practices for Better Mental Health'
    ]},
    { name: 'Nutrition', count: 15, topics: [
      'Mediterranean Diet Health Benefits',
      'Plant-Based Nutrition Guide',
      'Understanding Macronutrients',
      'Healthy Meal Planning on a Budget',
      'Superfoods: Fact vs Fiction',
      'Hydration and Health',
      'Sugar: How Much is Too Much?',
      'Protein Requirements by Age',
      'Healthy Snacking Strategies',
      'Food Allergies and Intolerances',
      'Gut Health and Probiotics',
      'Eating for Energy Throughout the Day',
      'Nutrition for Athletic Performance',
      'Reading Food Labels Effectively',
      'Sustainable and Healthy Eating'
    ]},
    { name: 'Fitness', count: 15, topics: [
      'Starting Your Fitness Journey',
      'Strength Training for Beginners',
      'Cardio vs Strength Training',
      'Home Workouts Without Equipment',
      'Exercise and Aging Well',
      'Preventing Workout Injuries',
      'HIIT: Benefits and Risks',
      'Yoga for Flexibility and Strength',
      'Running: Tips for New Runners',
      'Building a Sustainable Exercise Routine',
      'Exercise and Mental Health',
      'Recovery and Rest Days',
      'Functional Fitness for Daily Life',
      'Exercise During Pregnancy',
      'Sports Nutrition Basics'
    ]},
    { name: 'Chronic Disease', count: 15, topics: [
      'Living with Diabetes: Management Tips',
      'Heart Disease Prevention Strategies',
      'Managing High Blood Pressure',
      'Asthma: Triggers and Treatment',
      'Arthritis: Pain Management Options',
      'COPD: Breathing Easier',
      'Chronic Kidney Disease Awareness',
      'Thyroid Disorders Explained',
      'Managing Multiple Chronic Conditions',
      'Cancer Screening Guidelines',
      'Autoimmune Diseases Overview',
      'Osteoporosis Prevention',
      'Migraine Management Strategies',
      'Inflammatory Bowel Disease (IBD)',
      'Chronic Pain Management'
    ]},
    { name: 'Preventive Care', count: 12, topics: [
      'Annual Health Screenings by Age',
      'Vaccination Schedule for Adults',
      'Cancer Prevention Lifestyle Choices',
      'Dental Health and Overall Wellness',
      'Eye Care: When to See a Specialist',
      'Skin Cancer Prevention and Detection',
      'Heart Health Check-ups',
      'Bone Density Screening',
      'Sexual Health and STI Prevention',
      'Preventive Care for Women',
      'Preventive Care for Men',
      'Immunization for Travel'
    ]},
    { name: 'Telemedicine', count: 10, topics: [
      'Your First Telemedicine Appointment',
      'When to Use Telemedicine vs In-Person',
      'Privacy and Security in Telehealth',
      'Telemedicine for Mental Health',
      'Remote Patient Monitoring Benefits',
      'Choosing a Telemedicine Platform',
      'Telemedicine and Prescription Management',
      'Virtual Care for Chronic Conditions',
      'Pediatric Telemedicine',
      'Future of Digital Healthcare'
    ]},
    { name: "Women's Health", count: 12, topics: [
      'Menstrual Health and Cycle Tracking',
      'Pregnancy: First Trimester Guide',
      'Menopause: Symptoms and Management',
      'PCOS: Understanding and Treatment',
      'Breast Health and Self-Exams',
      'Postpartum Depression Awareness',
      'Fertility and Conception Tips',
      'Endometriosis: Signs and Support',
      'Birth Control Options Explained',
      'Bone Health for Women',
      'Prenatal Care Essentials',
      'Cervical Cancer Screening'
    ]},
    { name: "Men's Health", count: 10, topics: [
      'Prostate Health Screening',
      'Testosterone: Facts and Myths',
      'Male Fertility and Reproductive Health',
      'Heart Disease Risk in Men',
      'Mental Health Challenges for Men',
      'Healthy Aging for Men',
      'Erectile Dysfunction: Causes and Treatment',
      "Men's Skin Care Basics",
      'Testicular Cancer Awareness',
      'Hair Loss: Options and Solutions'
    ]},
    { name: 'Pediatrics', count: 10, topics: [
      'Childhood Vaccinations Explained',
      'Common Childhood Illnesses',
      'Nutrition for Growing Children',
      'Developmental Milestones',
      'Managing Childhood Allergies',
      'Screen Time Guidelines for Kids',
      'Childhood Obesity Prevention',
      'Teen Mental Health Support',
      'Sleep Needs by Age',
      'When to Call the Pediatrician'
    ]},
    { name: 'Senior Health', count: 10, topics: [
      'Healthy Aging: Top 10 Tips',
      'Fall Prevention for Seniors',
      'Medication Management in Older Adults',
      'Memory Loss: Normal vs Concerning',
      'Social Connection and Senior Health',
      'Exercise for Seniors',
      'Nutrition Needs as We Age',
      'Managing Multiple Medications',
      'Vision and Hearing Changes with Age',
      'Preparing for Medical Emergencies'
    ]}
  ];

  const authors = [
    { name: 'Dr. Sarah Mitchell', role: 'General Practitioner', image: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=400' },
    { name: 'Dr. James Chen', role: 'Cardiologist', image: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=400' },
    { name: 'Dr. Emma Laurent', role: 'Nutritionist', image: 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=400' },
    { name: 'Dr. Michael Roberts', role: 'Mental Health Specialist', image: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=400' },
    { name: 'Dr. Lisa Anderson', role: 'Pediatrician', image: 'https://images.unsplash.com/photo-1638202993928-7267aad84c31?w=400' },
    { name: 'Dr. David Martinez', role: 'Endocrinologist', image: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=400' },
    { name: 'Dr. Rachel Thompson', role: 'Family Medicine', image: 'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?w=400' },
    { name: 'Dr. Thomas Weber', role: 'Sports Medicine', image: 'https://images.unsplash.com/photo-1582750433449-648ed127bb54?w=400' },
    { name: 'Dr. Sophie Dubois', role: 'Dermatologist', image: 'https://images.unsplash.com/photo-1614608682850-e0d6ed316d47?w=400' },
    { name: 'Dr. John Patterson', role: 'Geriatric Specialist', image: 'https://images.unsplash.com/photo-1618498082410-b4aa22193b38?w=400' }
  ];

  // Master list of 124 completely unique images - one per article, NO DUPLICATES
  const uniqueImages = [
    // Mental Health (15)
    'https://images.unsplash.com/photo-1544027993-37dbfe43562a?w=800',
    'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=800',
    'https://images.unsplash.com/photo-1499209974431-9dddcece7f88?w=800',
    'https://images.unsplash.com/photo-1527689368864-3a821dbccc34?w=800',
    'https://images.unsplash.com/photo-1515191107209-c28698631303?w=800',
    'https://images.unsplash.com/photo-1573495627361-d9b87960b12d?w=800',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=800',
    'https://images.unsplash.com/photo-1524250502761-1ac6f2e30d43?w=800',
    'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=800',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800',
    'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=800',
    'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=800',
    'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=800',
    'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=800',
    
    // Nutrition (15)
    'https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=800',
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800',
    'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=800',
    'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800',
    'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=800',
    'https://images.unsplash.com/photo-1505576399279-565b52d4ac71?w=800',
    'https://images.unsplash.com/photo-1543362906-acfc16c67564?w=800',
    'https://images.unsplash.com/photo-1547592180-85f173990554?w=800',
    'https://images.unsplash.com/photo-1476718406336-bb5a9690ee2a?w=800',
    'https://images.unsplash.com/photo-1511688878353-3a2f5be94cd7?w=800',
    'https://images.unsplash.com/photo-1506368249639-73a05d6f6488?w=800',
    'https://images.unsplash.com/photo-1559181567-c3190ca9959b?w=800',
    'https://images.unsplash.com/photo-1551782450-a2132b4ba21d?w=800',
    'https://images.unsplash.com/photo-1482049016688-2d3e1b311543?w=800',
    'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=800',
    
    // Fitness (15)
    'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=800',
    'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800',
    'https://images.unsplash.com/photo-1541534741688-6078c6bfb5c5?w=800',
    'https://images.unsplash.com/photo-1579758682665-53a1a614eea6?w=800',
    'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=800',
    'https://images.unsplash.com/photo-1584735935682-2f2b69dff9d2?w=800',
    'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=800',
    'https://images.unsplash.com/photo-1538805060514-97d9cc17730c?w=800',
    'https://images.unsplash.com/photo-1526506118085-60ce8714f8c5?w=800',
    'https://images.unsplash.com/photo-1540206063137-4a88ca974d1a?w=800',
    'https://images.unsplash.com/photo-1605296867304-46d5465a13f1?w=800',
    'https://images.unsplash.com/photo-1550345332-09e3ac987658?w=800',
    'https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?w=800',
    'https://images.unsplash.com/photo-1483721310020-03333e577078?w=800',
    'https://images.unsplash.com/photo-1599058917212-d750089bc07e?w=800',
    
    // Chronic Disease (15)
    'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800',
    'https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?w=800',
    'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=800',
    'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=800',
    'https://images.unsplash.com/photo-1666214280557-f1b5022eb634?w=800',
    'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?w=800',
    'https://images.unsplash.com/photo-1581056771107-24ca5f033842?w=800',
    'https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?w=800',
    'https://images.unsplash.com/photo-1585421514738-01798e348b17?w=800',
    'https://images.unsplash.com/photo-1516549655169-df83a0774514?w=800',
    'https://images.unsplash.com/photo-1532938911079-1b06ac7ceec7?w=800',
    'https://images.unsplash.com/photo-1631815589968-fdb09a223b1e?w=800',
    'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=800',
    'https://images.unsplash.com/photo-1584467735815-f778f274e296?w=800',
    'https://images.unsplash.com/photo-1559757175-0eb30cd8c063?w=800',
    
    // Preventive Care (12)
    'https://images.unsplash.com/photo-1505751172876-fa1923c5c528?w=800',
    'https://images.unsplash.com/photo-1551190822-a9333d879b1f?w=800',
    'https://images.unsplash.com/photo-1527613426441-4da17471b66d?w=800',
    'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=800',
    'https://images.unsplash.com/photo-1551076805-e1869033e561?w=800',
    'https://images.unsplash.com/photo-1544991875-5de195f6244d?w=800',
    'https://images.unsplash.com/photo-1582719471384-894fbb16e074?w=800',
    'https://images.unsplash.com/photo-1618498082410-b4aa22193b38?w=800',
    'https://images.unsplash.com/photo-1563213126-a4273aed2016?w=800',
    'https://images.unsplash.com/photo-1551601651-2a8555f1a136?w=800',
    'https://images.unsplash.com/photo-1530497610245-94d3c16cda28?w=800',
    'https://images.unsplash.com/photo-1571772996211-2f02c9727629?w=800',
    
    // Telemedicine (10)
    'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=800',
    'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?w=800',
    'https://images.unsplash.com/photo-1516574187841-cb9cc2ca948b?w=800',
    'https://images.unsplash.com/photo-1603791440384-56cd371ee9a7?w=800',
    'https://images.unsplash.com/photo-1584982751601-97dcc096659c?w=800',
    'https://images.unsplash.com/photo-1587825140708-dfaf72ae4b04?w=800',
    'https://images.unsplash.com/photo-1582560475093-ba66accbc424?w=800',
    'https://images.unsplash.com/photo-1598256989800-fe5f95da9787?w=800',
    'https://images.unsplash.com/photo-1586281010691-31f762366bd5?w=800',
    'https://images.unsplash.com/photo-1504813184591-01572f98c85f?w=800',
    
    // Women's Health (12)
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=800',
    'https://images.unsplash.com/photo-1580618672591-eb180b1a973f?w=800',
    'https://images.unsplash.com/photo-1555252333-9f8e92e65df9?w=800',
    'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=800',
    'https://images.unsplash.com/photo-1489424731084-a5d8b219a5bb?w=800',
    'https://images.unsplash.com/photo-1576089172869-4f5f6f315620?w=800',
    'https://images.unsplash.com/photo-1630088062270-995b6021c0f5?w=800',
    'https://images.unsplash.com/photo-1578357078586-491adf1aa5ba?w=800',
    'https://images.unsplash.com/photo-1492551557933-34265f7af79e?w=800',
    'https://images.unsplash.com/photo-1601758228041-f3b2795255f1?w=800',
    'https://images.unsplash.com/photo-1586165368502-1bad197a6461?w=800',
    'https://images.unsplash.com/photo-1583947581924-860bda5062d4?w=800',
    
    // Men's Health (10)
    'https://images.unsplash.com/photo-1594381898411-846e7d193883?w=800',
    'https://images.unsplash.com/photo-1587588354456-ae376af71a25?w=800',
    'https://images.unsplash.com/photo-1568602471122-7832951cc4c5?w=800',
    'https://images.unsplash.com/photo-1552058544-f2b08422138a?w=800',
    'https://images.unsplash.com/photo-1600353068440-6361ef3a86e8?w=800',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=800',
    'https://images.unsplash.com/photo-1558203728-00f45181dd84?w=800',
    'https://images.unsplash.com/photo-1542190891-2093d38760f2?w=800',
    'https://images.unsplash.com/photo-1556157382-97eda2f9e2bf?w=800',
    'https://images.unsplash.com/photo-1566753323558-f4e0952af115?w=800',
    
    // Pediatrics (10)
    'https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?w=800',
    'https://images.unsplash.com/photo-1476703993599-0035a21b17a9?w=800',
    'https://images.unsplash.com/photo-1587616211892-c0e2b57db1bb?w=800',
    'https://images.unsplash.com/photo-1519340241574-2cec6aef0c01?w=800',
    'https://images.unsplash.com/photo-1474540412665-1cdae210ae6b?w=800',
    'https://images.unsplash.com/photo-1596464716127-f2a82984de30?w=800',
    'https://images.unsplash.com/photo-1471286174890-9c112ffca5b4?w=800',
    'https://images.unsplash.com/photo-1544776193-352d25ca82cd?w=800',
    'https://images.unsplash.com/photo-1622180203374-9524a54b734d?w=800',
    'https://images.unsplash.com/photo-1599459183200-59c7687a0275?w=800',
    
    // Senior Health (10)
    'https://images.unsplash.com/photo-1581579438747-1dc8d17bbce4?w=800',
    'https://images.unsplash.com/photo-1571156783572-75e8152f6628?w=800',
    'https://images.unsplash.com/photo-1535850452-8f8c95b85d2b?w=800',
    'https://images.unsplash.com/photo-1566616213894-2d4e1baee5d8?w=800',
    'https://images.unsplash.com/photo-1581579182168-f8bd0e69da68?w=800',
    'https://images.unsplash.com/photo-1622158739652-4bce5e00305e?w=800',
    'https://images.unsplash.com/photo-1489549132488-d00b7eee80f1?w=800',
    'https://images.unsplash.com/photo-1521511765224-4a7d3dec7eb8?w=800',
    'https://images.unsplash.com/photo-1517676109075-9a94d44145d1?w=800',
    'https://images.unsplash.com/photo-1532720049959-8a8a7c5e3bc0?w=800'
  ];

  let articleId = 1;
  let imageIndex = 0; // Track which unique image to use

  categories.forEach(category => {
    category.topics.forEach((topic) => {
      const author = authors[articleId % authors.length];
      const readTime = `${Math.floor(Math.random() * 5) + 3} min read`;
      const daysAgo = Math.floor(Math.random() * 180);
      const publishedDate = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      
      // Get unique image sequentially - each article gets its own image
      const image = uniqueImages[imageIndex] || uniqueImages[0];
      imageIndex++; // Move to next image for next article
      
      articles.push({
        id: String(articleId),
        title: topic,
        excerpt: generateExcerpt(topic, category.name),
        content: generateFullContent(topic, category.name),
        author: author.name,
        authorRole: author.role,
        authorImage: author.image,
        category: category.name,
        readTime,
        publishedDate,
        image: image,
        tags: generateTags(topic, category.name),
        featured: articleId <= 6
      });
      
      articleId++;
    });
  });

  return articles;
}

function generateExcerpt(topic: string, category: string): string {
  const excerpts: Record<string, string> = {
    'Mental Health': `Understanding ${topic.toLowerCase()} is crucial for overall well-being. Learn evidence-based strategies and expert insights to support your mental health journey.`,
    'Nutrition': `Discover the science behind ${topic.toLowerCase()} and how proper nutrition can transform your health and energy levels.`,
    'Fitness': `Get expert guidance on ${topic.toLowerCase()} to build strength, improve endurance, and achieve your fitness goals safely.`,
    'Chronic Disease': `Comprehensive guide to ${topic.toLowerCase()} with practical tips for managing symptoms and improving quality of life.`,
    'Preventive Care': `Stay ahead of health issues with ${topic.toLowerCase()}. Prevention is the best medicine for long-term wellness.`,
    'Telemedicine': `Learn how ${topic.toLowerCase()} is revolutionizing healthcare delivery and making medical care more accessible.`,
    "Women's Health": `Essential information about ${topic.toLowerCase()} every woman should know for optimal health and wellness.`,
    "Men's Health": `Important insights on ${topic.toLowerCase()} to help men maintain their health and prevent common issues.`,
    'Pediatrics': `Expert pediatric advice on ${topic.toLowerCase()} to keep your children healthy and thriving.`,
    'Senior Health': `Age gracefully with guidance on ${topic.toLowerCase()} designed specifically for older adults.`
  };
  
  return excerpts[category] || `Comprehensive guide to ${topic.toLowerCase()} with expert medical insights and practical advice.`;
}

function generateFullContent(topic: string, category: string): string {
  return `
# ${topic}

## Introduction

Welcome to our comprehensive guide on ${topic.toLowerCase()}. This article provides evidence-based information and practical strategies to help you make informed decisions about your health.

## Understanding ${topic}

${topic} is an important aspect of ${category.toLowerCase()} that affects many people. Understanding the fundamentals can help you take proactive steps toward better health and wellness.

## Key Points to Consider

- **Evidence-Based Information**: All recommendations are backed by current medical research
- **Practical Application**: Learn how to implement these strategies in your daily life
- **Professional Guidance**: Always consult with healthcare providers for personalized advice
- **Holistic Approach**: Consider how this topic relates to your overall health and wellness

## Common Questions and Concerns

Many people have questions about ${topic.toLowerCase()}. It's important to seek reliable information from trusted healthcare professionals and evidence-based sources.

### What You Should Know

Understanding the basics of ${topic.toLowerCase()} empowers you to make better health decisions. Stay informed, ask questions, and work collaboratively with your healthcare team.

### When to Seek Professional Help

If you have concerns about ${topic.toLowerCase()}, don't hesitate to consult with a healthcare provider. Early intervention and professional guidance can make a significant difference in health outcomes.

## Practical Strategies

Implementing positive changes doesn't have to be overwhelming. Start with small, manageable steps and gradually build upon your success.

### Daily Habits

Incorporating healthy habits into your daily routine is key to long-term success. Consistency matters more than perfection.

### Long-Term Planning

Think about your health as a long-term investment. The choices you make today impact your wellbeing tomorrow.

## Conclusion

${topic} is an important aspect of your overall health journey. By staying informed and working with healthcare professionals, you can make decisions that support your health goals. Remember, everyone's health journey is unique, and what works for one person may not work for another.

**Disclaimer**: This article is for informational purposes only and should not replace professional medical advice. Always consult with qualified healthcare providers regarding your specific health concerns.

---

*For more health information and to book appointments with healthcare providers, visit Mediloop - your comprehensive digital health platform.*
  `.trim();
}

function generateTags(topic: string, category: string): string[] {
  const commonTags = [category, 'Health', 'Wellness'];
  const topicTags: string[] = [];
  
  // Extract key words from topic
  const words = topic.split(' ');
  words.forEach(word => {
    if (word.length > 4 && !['with', 'and', 'the', 'for'].includes(word.toLowerCase())) {
      topicTags.push(word);
    }
  });
  
  return [...commonTags, ...topicTags.slice(0, 3)];
}

// Get all articles
export async function getAllArticles(): Promise<Article[]> {
  const articleIds = await kv.get('article_ids') as string[];
  if (!articleIds || articleIds.length === 0) {
    return [];
  }
  
  const promises = articleIds.map(id => kv.get(`article_${id}`));
  const articles = await Promise.all(promises);
  
  return articles.filter(a => a !== null) as Article[];
}

// Get article by ID
export async function getArticleById(id: string): Promise<Article | null> {
  return await kv.get(`article_${id}`) as Article | null;
}

// Get articles by category
export async function getArticlesByCategory(category: string): Promise<Article[]> {
  const allArticles = await getAllArticles();
  return allArticles.filter(article => article.category === category);
}

// Get featured articles
export async function getFeaturedArticles(): Promise<Article[]> {
  const allArticles = await getAllArticles();
  return allArticles.filter(article => article.featured).slice(0, 6);
}

// Reset articles - delete all and reinitialize
export async function resetArticles() {
  // Delete the initialization flag
  await kv.del('articles_initialized');
  
  // Get all article IDs and delete them
  const articleIds = await kv.get('article_ids') as string[];
  if (articleIds && articleIds.length > 0) {
    const deletePromises = articleIds.map(id => kv.del(`article_${id}`));
    await Promise.all(deletePromises);
  }
  
  // Delete article IDs list
  await kv.del('article_ids');
  
  // Reinitialize with new data
  await initializeArticles();
  
  console.log('Articles reset successfully');
}

// Like an article
export async function likeArticle(articleId: string): Promise<number> {
  const article = await getArticleById(articleId);
  if (!article) {
    throw new Error('Article not found');
  }
  
  const likes = (article.likes || 0) + 1;
  article.likes = likes;
  
  await kv.set(`article_${articleId}`, article);
  return likes;
}

// Rate an article
export async function rateArticle(articleId: string, rating: number): Promise<{ averageRating: number; totalRatings: number }> {
  const article = await getArticleById(articleId);
  if (!article) {
    throw new Error('Article not found');
  }
  
  const currentTotal = article.totalRatings || 0;
  const currentAverage = article.averageRating || 0;
  
  // Calculate new average
  const newTotal = currentTotal + 1;
  const newAverage = ((currentAverage * currentTotal) + rating) / newTotal;
  
  article.averageRating = newAverage;
  article.totalRatings = newTotal;
  
  await kv.set(`article_${articleId}`, article);
  
  return {
    averageRating: newAverage,
    totalRatings: newTotal
  };
}

// Add comment to article
export async function addComment(articleId: string, authorName: string, content: string): Promise<Comment> {
  const article = await getArticleById(articleId);
  if (!article) {
    throw new Error('Article not found');
  }
  
  // Get existing comments
  const existingComments = await getComments(articleId);
  
  // Create new comment
  const comment: Comment = {
    id: `${articleId}_${Date.now()}`,
    articleId,
    authorName,
    content,
    createdAt: new Date().toISOString()
  };
  
  // Add to comments list
  const updatedComments = [...existingComments, comment];
  await kv.set(`article_comments_${articleId}`, updatedComments);
  
  return comment;
}

// Get comments for article
export async function getComments(articleId: string): Promise<Comment[]> {
  const comments = await kv.get(`article_comments_${articleId}`) as Comment[];
  return comments || [];
}
