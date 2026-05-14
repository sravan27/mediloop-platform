# Mediloop Homepage - Figma Design Specifications

## 📋 Table of Contents
1. [Design System](#design-system)
2. [Page Structure](#page-structure)
3. [Component Specifications](#component-specifications)
4. [Responsive Breakpoints](#responsive-breakpoints)
5. [Animations & Interactions](#animations--interactions)
6. [Assets & Images](#assets--images)

---

## 🎨 Design System

### Color Palette

#### Primary Colors
- **Teal 600**: `#0D9488` (Primary brand color)
- **Teal 700**: `#0F766E` (Hover states)
- **Teal 500**: `#14B8A6` (Lighter accents)
- **Teal 400**: `#2DD4BF` (Progress indicators)
- **Teal 100**: `#CCFBF1` (Badges, light backgrounds)
- **Teal 50**: `#F0FDFA` (Section backgrounds)

#### Secondary Colors
- **Cyan 600**: `#0891B2`
- **Cyan 700**: `#0E7490`
- **Cyan 400**: `#22D3EE`
- **Cyan 50**: `#ECFEFF`

#### Feature Colors (Used in different sections)
- **Blue**: `#3B82F6` → `#6366F1` (Blue-Indigo gradient)
- **Green**: `#34D399` → `#14B8A6` (Emerald-Teal gradient)
- **Purple**: `#C084FC` → `#EC4899` (Purple-Pink gradient)
- **Orange**: `#F97316` → `#F59E0B` (Orange-Amber gradient)
- **Pink**: `#FB7185` → `#FB923C` (Rose-Orange gradient)
- **Indigo**: `#818CF8` → `#A78BFA` (Indigo-Violet gradient)

#### Neutral Colors
- **White**: `#FFFFFF`
- **Gray 50**: `#F9FAFB`
- **Gray 100**: `#F3F4F6`
- **Gray 200**: `#E5E7EB`
- **Gray 300**: `#D1D5DB`
- **Gray 400**: `#9CA3AF`
- **Gray 600**: `#4B5563`
- **Gray 700**: `#374151`
- **Gray 800**: `#1F2937`
- **Gray 900**: `#111827`

#### Status Colors
- **Success Green**: `#10B981`
- **Warning Yellow**: `#FBBF24`
- **Error Red**: `#EF4444`

### Typography

#### Font Family
- **Primary**: System fonts (Default) - Figma equivalent: Use Inter or SF Pro

#### Font Sizes
- **7xl**: 72px (4.5rem) - Hero titles
- **6xl**: 60px (3.75rem) - Large hero titles
- **5xl**: 48px (3rem) - Section titles
- **4xl**: 36px (2.25rem) - Large headings
- **3xl**: 30px (1.875rem) - Medium headings
- **2xl**: 24px (1.5rem) - Card titles
- **xl**: 20px (1.25rem) - Large body text
- **lg**: 18px (1.125rem) - Medium body text
- **base**: 16px (1rem) - Default body text
- **sm**: 14px (0.875rem) - Small text
- **xs**: 12px (0.75rem) - Extra small text

#### Font Weights
- **Bold**: 700 - Headings
- **Semibold**: 600 - Subheadings
- **Medium**: 500 - Buttons, labels
- **Normal**: 400 - Body text

#### Line Heights
- All text uses **1.5** line height by default

### Spacing System
- **4px** (0.25rem)
- **8px** (0.5rem)
- **12px** (0.75rem)
- **16px** (1rem)
- **20px** (1.25rem)
- **24px** (1.5rem)
- **32px** (2rem)
- **40px** (2.5rem)
- **48px** (3rem)
- **64px** (4rem)
- **80px** (5rem)
- **96px** (6rem)
- **128px** (8rem)

### Border Radius
- **sm**: 8px (rounded-lg)
- **md**: 12px (rounded-xl)
- **lg**: 16px (rounded-2xl)
- **xl**: 24px (rounded-3xl)
- **full**: 9999px (rounded-full - circles, pills)

### Shadows
- **Small**: `0 1px 2px 0 rgba(0, 0, 0, 0.05)`
- **Medium**: `0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)`
- **Large**: `0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)`
- **XL**: `0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)`
- **2XL**: `0 25px 50px -12px rgba(0, 0, 0, 0.25)`

### Effects

#### Glassmorphism (Backdrop Blur)
- Background: White with 90-95% opacity
- Backdrop filter: Blur(12px)
- Border: 1px solid white/20-30% opacity

---

## 📐 Page Structure

### Layout
- **Max Container Width**: 1280px (max-w-7xl)
- **Horizontal Padding**: 
  - Mobile: 16px (px-4)
  - Tablet: 24px (px-6)
  - Desktop: 32px (px-8)

### Section Order (Top to Bottom)
1. Header (Sticky)
2. Hero Carousel Section
3. Features Section
4. Steps Section
5. Testimonials Section
6. Stats Section
7. Partner Network Section
8. Newsletter Section
9. Footer
10. Cookie Banner (Fixed bottom)

---

## 🧩 Component Specifications

## 1. HEADER

### Layout
- **Height**: 80px (h-20)
- **Background**: White with 95% opacity + backdrop blur
- **Position**: Sticky top
- **Border**: Bottom border 1px, Gray 100
- **Z-index**: 50

### Elements

#### Logo
- **Height**: 64px (h-16)
- **Position**: Left side
- **Image**: Mediloop logo (use provided asset)

#### Navigation (Desktop - hidden on mobile)
- **Display**: Horizontal flex, space between 32px
- **Font**: Medium weight, Gray 700
- **Hover**: Teal 600
- **Items**:
  - "Services" (link)
  - "For Patients" (with chevron down icon)
  - "For Providers" (with chevron down icon)
  - "About" (link)

#### Right Side Actions
- **Buttons**:
  - "Log in" - Ghost variant, Gray 700, hover Teal 600/Teal 50 background
  - "Get Started" - Teal 600 background, white text, rounded-xl (12px radius), px-6 py-2.5

#### Mobile Menu (< 1024px)
- **Toggle Icon**: Hamburger/X icon, 24px
- **Dropdown**: Full width, padding 16px vertical
- **Links**: Vertical stack, 16px spacing
- **Border**: Top border Gray 100

---

## 2. HERO CAROUSEL SECTION

### Overall Layout
- **Min Height**: 100vh (full screen)
- **Background**: Each slide has its own background image OR montage
- **Section Padding**: 64px vertical on mobile, 80px on desktop

### Carousel Navigation (Top Center)
- **Position**: Top center, 24px from top (32px on desktop)
- **Background**: Gray 900 with 40% opacity + backdrop blur
- **Border**: 1px white with 20% opacity
- **Padding**: 8px horizontal, 12px vertical (16px/24px on tablet)
- **Border Radius**: Full (pill shape)
- **Shadow**: Large

#### Progress Dots
- **Size**: 20px × 20px (24px on desktop)
- **Spacing**: 8px between dots (12px on desktop)
- **Each Dot**:
  - **Outer Ring**: SVG circle, 20px radius, Gray with transparency
  - **Progress Ring**: Teal 500 (#14B8A6), 3px stroke
  - **Center Dot**: 10px × 10px
    - Active/Complete: White with glow shadow
    - Inactive: Gray 400
  - **Animation**: Progress fills clockwise over 10 seconds

### Content Layout (2 Column Grid on Desktop)

#### Left Column - Text Content
- **Background**: Gray 900 with 20% opacity + backdrop blur + rounded corners
- **Padding**: 32px all sides (64px on desktop)
- **Order**: Second on mobile, First on desktop

##### Badge
- **Background**: White 90% opacity + backdrop blur
- **Border**: 1px white 30% opacity
- **Padding**: 6px horizontal, 8px vertical
- **Border Radius**: Full
- **Icon**: CheckCircle, 16px, Teal 600
- **Text**: 14px, Gray 700, medium weight

##### Heading
- **Title Line**: 48px on mobile, 56px tablet, 72px desktop
- **Color**: White
- **Font Weight**: Bold
- **Line Height**: 1.1
- **Drop Shadow**: Large
- **Gradient Title**: Second line with gradient (changes per slide)
  - Slide 1: Teal 400 → Cyan 400
  - Slide 2: Blue 400 → Indigo 400
  - Slide 3: Purple 400 → Pink 400
  - Slide 4: Orange 400 → Amber 400

##### Description
- **Font Size**: 16px mobile, 20px desktop
- **Color**: White
- **Max Width**: ~700px
- **Line Height**: Relaxed (1.625)
- **Drop Shadow**: Medium

##### Call-to-Action Buttons (2 buttons side by side)
1. **Primary Button**:
   - Background: Changes per slide (Teal 600, Blue 600, Purple 600, Orange 600)
   - Text: White
   - Padding: 24px horizontal, 16px vertical
   - Border Radius: 12px
   - Shadow: Large
   - Icon: ArrowRight, 20px, animates right on hover
   - Text: "Start Your Journey"

2. **Secondary Button**:
   - Background: White 90% opacity + backdrop blur
   - Text: Gray 800
   - Border: White 70% opacity
   - Hover: Full white, Gray 900 text
   - Icon: Play, 20px
   - Text: "Watch Demo"

##### Stats Row
- **Display**: Flex row, space between
- **Spacing**: 32px between items on desktop
- **Padding Top**: 32px
- **Each Stat**:
  - Value: 24px mobile / 36px desktop, White, bold, drop shadow
  - Label: 12px mobile / 14px desktop, Gray 200

#### Right Column - UI Cards
- **Order**: First on mobile, Second on desktop

##### Card 1 (Top Card)
- **Background**: White 95% opacity + backdrop blur
- **Border Radius**: 16px mobile, 24px desktop
- **Padding**: 16px mobile, 24px desktop
- **Shadow**: 2XL
- **Transform**: Rotate 1deg, hover to 0deg
- **Transition**: 300ms

**Structure**:
- **Icon Box**: 
  - Size: 40px × 40px (48px desktop)
  - Background: Gradient (changes per slide)
  - Border Radius: 12px
  - Icon: 20px (24px desktop), white
- **Title**: 14px (16px desktop), Gray 900, semibold
- **Subtitle**: 12px (14px desktop), Gray 600
- **Detail Text**: 12px (14px desktop), Gray 600
- **Badge**: 
  - Background: Green 100 or Orange 100
  - Text: Green 700 or Orange 700
  - Padding: 4px horizontal, 2px vertical
  - Border Radius: Full
  - Font Size: 12px
- **Button**: Full width, colored background (matches slide theme)

##### Card 2 (Bottom Card)
- **Same styling as Card 1** except:
- **Transform**: Rotate -1deg, hover to 0deg
- **Margin Left**: 32px on desktop (creates offset)
- **Additional Element**: 
  - Progress Bar:
    - Background: Gray 100
    - Height: 8px
    - Border Radius: Full
    - Fill: Gradient (matches slide theme)
    - Width: Varies by slide (60%-100%)

##### Mini Card (Hidden on Mobile)
- **Position**: Absolute, top 64px, right 0
- **Background**: White 90% opacity + backdrop blur
- **Border Radius**: 16px
- **Padding**: 16px
- **Transform**: Rotate 2deg, hover to 0deg
- **Shadow**: Large
- **Icon Box**: 32px × 32px, Blue gradient
- **Metric**: 
  - Label: 12px, Gray 900, medium
  - Value: 18px, Blue 600, bold

### Slide 4 - Delivery Montage (Special)
Instead of single background image, shows 4-panel montage:

#### 4-Panel Grid
- **Layout**: 2 × 2 grid
- **Gap**: 4px mobile, 8px tablet
- **Background**: Gradient Orange 50 → Amber 50 → Yellow 50

**Each Panel**:
- **Image**: Full coverage, object-fit: cover
- **Hover**: Scale 110%, 500ms transition
- **Overlay**: Gradient (orange/amber variations), 20% opacity, increases to 30% on hover
- **Label Container**:
  - Position: Bottom
  - Background: Gradient black 80% → transparent
  - Padding: 12px mobile / 24px desktop
- **Label Text**: 
  - Color: White
  - Size: 14px mobile / 20px desktop
  - Font Weight: Semibold
  - Drop Shadow: Large
- **Step Number Badge**:
  - Position: Top right
  - Size: 32px mobile / 48px desktop
  - Background: White 90% + backdrop blur
  - Border Radius: Full
  - Shadow: Large
  - Number: Orange 600, bold, 14px mobile / 18px desktop

**Panel Content**:
1. "1. Pharmacist Receives" - Real photo of pharmacist at counter with shelves
2. "2. Package Ready" - Medical package/parcel
3. "3. On the Way" - Delivery driver with vehicle
4. "4. Delivered" - Package at front door

### Bottom Gradient
- **Height**: 128px
- **Background**: Gradient from transparent → white
- **Position**: Absolute bottom

---

## 3. FEATURES SECTION

### Section Layout
- **Background**: Gradient from Gray 50 → White → Teal 50/30
- **Padding**: 64px vertical mobile, 96px desktop
- **Overflow**: Hidden

### Header
- **Alignment**: Center
- **Margin Bottom**: 48px mobile, 80px desktop

#### Badge
- **Background**: Teal 100
- **Padding**: 8px horizontal, 16px vertical
- **Border Radius**: Full
- **Text**: "Why Choose Mediloop", 14px, Teal 700

#### Title
- **Size**: 36px mobile / 48px tablet / 60px desktop
- **Color**: Gray 900
- **Font Weight**: Bold
- **Margin Bottom**: 16px mobile, 24px desktop
- **Padding Horizontal**: 16px

#### Description
- **Size**: 18px mobile / 20px desktop
- **Color**: Gray 600
- **Max Width**: 768px
- **Line Height**: Relaxed
- **Padding Horizontal**: 16px

### Feature Cards (6 Total)
- **Layout**: Zigzag (alternating left-right)
- **Spacing Between**: 64px mobile / 128px desktop
- **Grid**: Single column mobile, 2 columns desktop

#### Card Structure (Each Feature)

**Image Side** (Left on even, Right on odd):
- **Max Width**: 448px, centered on mobile
- **Aspect Ratio**: 1:1 (square)

**Background Blur Effect**:
- Position: Absolute, inset 0
- Gradient: Matches feature gradient
- Opacity: 20%
- Filter: Blur 60px
- Scale: 150%

**Decorative Circle** (Hidden on mobile):
- Size: 128px × 128px
- Background: Feature gradient
- Opacity: 10%
- Border Radius: Full
- Position: -32px from edge, -32px from top

**Image Container**:
- **Gradient Background Layer**:
  - Position: Absolute
  - Border Radius: 16px mobile / 24px desktop
  - Background: Feature gradient
  - Transform: Rotate 3deg
  - Hover: Rotate 6deg (500ms transition)

- **White Card with Image**:
  - Background: White
  - Border Radius: 16px mobile / 24px desktop
  - Padding: 12px mobile / 16px desktop
  - Shadow: 2XL
  - Transform: Rotate -3deg
  - Hover: Rotate 0deg (500ms transition)
  - **Image**: Rounded corners (12px mobile / 16px desktop), object-fit: cover

**Floating Badge** (Bottom of image):
- Position: Absolute, bottom 16px, right/left 0 (alternates)
- Background: White
- Border Radius: 12px mobile / 16px desktop
- Shadow: XL
- Padding: 16px / 24px
- Hover: Scale 105%
- **Icon Box**: 40px × 48px, gradient background, rounded
- **Text**:
  - "Feature #1-6": 12px, Gray 500
  - Title: 14px (16px desktop), Gray 900, bold

**Content Side**:
- **Spacing**: 16px (24px desktop) between elements
- **Padding Horizontal**: 16px mobile

**Large Icon**:
- Size: 64px × 64px (80px desktop)
- Background: Feature gradient
- Border Radius: 12px (16px desktop)
- Shadow: XL
- Icon: 32px (40px desktop), white

**Title**:
- Size: 24px mobile / 36px desktop
- Color: Gray 900
- Font Weight: Bold
- Margin Bottom: 12px (16px desktop)

**Description**:
- Size: 16px (18px desktop)
- Color: Gray 600
- Line Height: Relaxed

**Feature List** (2 items):
- Spacing: 8px (12px desktop) between items
- Each item:
  - Bullet: 8px × 8px circle, gradient background
  - Text: 14px (16px desktop), Gray 700

**CTA Button**:
- Background: Feature gradient
- Text: White
- Padding: 10px horizontal (24px desktop), 10px vertical (12px desktop)
- Border Radius: 12px
- Hover: Shadow large, scale 105%
- Icon: ArrowRight, 16px (20px desktop), animates right on hover
- Text: "Learn More"

**Feature Gradients**:
1. Expert Consultations: Teal → Cyan
2. Fast Delivery: Blue → Indigo
3. Secure & Private: Green → Teal
4. 24/7 Support: Purple → Pink
5. Personalized Care: Rose → Orange
6. Digital First: Indigo → Violet

---

## 4. STEPS SECTION

### Section Layout
- **Background**: White with gradient overlay (Gray 50 → White)
- **Padding**: 64px vertical mobile, 96px desktop
- **Overflow**: Hidden

### Decorative Background
- Large circle blur: 384px × 384px, Teal 100 → Cyan 100, opacity 20%, blur 3xl
- Position: Top center

### Header (Same as Features Section)
- Badge: "How It Works", Teal 100 background
- Title: "Get Started in Three Simple Steps"
- Description: "Join thousands of patients..."

### Steps Grid
- **Layout**: Single column mobile, 3 columns desktop
- **Gap**: 32px mobile, 48px desktop

#### Each Step Card
- **Background**: White
- **Border**: 1px Gray 100
- **Border Radius**: 16px mobile / 24px desktop
- **Padding**: 24px mobile / 32px desktop
- **Shadow**: Large
- **Hover**: Shadow 2XL, translate -8px vertical (500ms)

**Connecting Line** (Desktop only, hidden on mobile):
- Position: Absolute, top 64px, left 32px to right 0
- Height: 2px
- Background: Gradient Gray 200 → transparent
- Only shown between steps (not after last step)

**Header Row**:
- Display: Flex, space between
- Margin Bottom: 16px (24px desktop)

**Icon Box**:
- Size: 56px × 64px
- Background: Gradient (changes per step)
- Border Radius: 12px (16px desktop)
- Shadow: Large
- Icon: 28px (32px desktop), white

**Step Number**:
- Size: 60px (72px desktop)
- Color: Gradient (matches step)
- Opacity: 10%
- Font Weight: Bold
- Background Clip: Text (gradient text)

**Content**:
- Spacing: 16px (24px desktop)

**Title**:
- Size: 20px (24px desktop)
- Color: Gray 900
- Font Weight: Bold

**Description**:
- Size: 14px (16px desktop)
- Color: Gray 600
- Line Height: Relaxed

**Button**:
- Width: Full
- Background: Gradient (matches step)
- Text: White
- Border Radius: 12px
- Icon: ArrowRight with hover animation
- Hover: Opacity 90%, shadow large

**Step Gradients**:
1. Teal 500 → Cyan 500
2. Blue 500 → Indigo 500
3. Purple 500 → Pink 500

### Bottom CTA Card
- **Margin Top**: 48px (80px desktop)
- **Background**: Gradient Teal 600 → Cyan 600
- **Border Radius**: 16px (24px desktop)
- **Padding**: 32px (48px desktop)
- **Text**: White, center aligned
- **Title**: 24px (36px desktop), bold
- **Description**: 18px (20px desktop), Teal 100, max width 768px
- **Button**: White background, Teal 600 text, hover Gray 100

---

## 5. TESTIMONIALS SECTION

### Section Layout
- **Background**: Gradient from Teal 50 → Cyan 50 → Blue 50
- **Padding**: 80px vertical

### Header
- Badge: Quote icon + "What People Say", White 80% + backdrop blur
- Title: "Loved by **Healthcare Community**" (gradient on "Healthcare Community")
- Gradient: Teal 600 → Cyan 600
- Description: 20px, Gray 600

### Testimonials Grid
- **Layout**: Single card mobile, 3 cards desktop
- **Gap**: 32px
- **Margin Bottom**: 48px

#### Testimonial Card
- **Background**: White 80% opacity + backdrop blur
- **Border**: 1px white 50% opacity
- **Border Radius**: 24px
- **Padding**: 32px
- **Shadow**: Large
- **Transition**: 500ms
- **Middle Card**: Scale 105%, shadow 2XL, opacity 100%
- **Side Cards**: Opacity 75%
- **Display**: Flex column with flexible content height

**Rating Stars**:
- Size: 20px each
- Color: Yellow 400, fill current
- Count: 5 stars
- Margin Bottom: 24px

**Quote**:
- Text: Gray 700, italic
- Line Height: Relaxed
- Margin Bottom: 24px
- Flex: Grow to fill space
- Wrapped in quotes

**Author Section** (Always at bottom):
- Display: Flex row
- Spacing: 16px
- Margin Top: Auto

**Avatar**:
- Size: 48px × 48px
- Border Radius: Full
- Border: 2px Teal 200
- Object Fit: Cover

**Author Info**:
- Name: Gray 900, semibold
- Role: 14px, Gray 600

### Navigation
- **Position**: Center
- **Buttons**: 2 buttons (Prev/Next)
  - Size: 48px × 48px
  - Border Radius: Full
  - Border: Teal 200
  - Text: Teal 600
  - Hover: Teal 50 background
  - Icon: ChevronLeft/Right, 20px
  - Spacing: 16px between

### Dots Indicator
- **Margin Top**: 24px
- **Center aligned**
- **Spacing**: 8px
- **Each Dot**:
  - Size: 12px × 12px
  - Border Radius: Full
  - Active: Teal 600
  - Inactive: Gray 300
  - Transition: Colors

---

## 6. STATS SECTION

### Section Layout
- **Background**: Gradient from Teal 600 → Cyan 700
- **Padding**: 80px vertical
- **Position**: Relative
- **Overflow**: Hidden

### Background Decoration
- Circle 1: 256px × 256px, white, opacity 20%, blur 3xl, top right
- Circle 2: 320px × 320px, white 30%, opacity 20%, blur 3xl, bottom left

### Header
- **Color**: White
- **Title**: 36px, bold, margin bottom 16px
- **Description**: 20px, Teal 100, max width 768px, center

### Stats Grid
- **Layout**: Single column mobile, 2 columns tablet, 4 columns desktop
- **Gap**: 32px

#### Stat Card
- **Background**: White 10% + backdrop blur
- **Border Radius**: 16px
- **Padding**: 32px
- **Hover**: White 20% background, scale 105% (300ms transition)

**Value**:
- Size: 36px desktop (48px large screens)
- Color: White
- Font Weight: Bold

**Growth Badge**:
- Display: Flex row, center
- Spacing: 8px
- Margin: 16px vertical
- Icon: TrendingUp, 16px, green 300
- Text: Green 300, medium weight

**Label**:
- Color: White
- Font Weight: Semibold

**Description**:
- Size: 14px
- Color: Teal 100

### Organization Carousel (Bottom)
- **Margin Top**: 64px
- **Label**: "Trusted by leading healthcare organizations", Teal 100, center
- **Margin Bottom**: 32px

#### Carousel Container
- **Overflow**: Hidden
- **Animation**: Scroll left infinite, 20s linear

**Logo Cards**:
- Size: 128px × 64px
- Background: White 20% + backdrop blur
- Border Radius: 8px
- Padding: 16px
- Spacing: 48px between
- Text: White 80%, semibold
- Duplicate set for seamless loop

---

## 7. PARTNER NETWORK SECTION

### Section Layout
- **Background**: White
- **Padding**: 96px vertical

### Header
- Badge: Handshake icon + "Partner Program", Purple 100 background, Purple 600/700 text
- Title: "Join Our Partner Network", 48px (60px desktop)
- Description: 20px, Gray 600, max width 768px

### Partner Types Card
- **Background**: Gradient Purple 50 → Pink 50
- **Border Radius**: 24px
- **Padding**: 48px
- **Margin Bottom**: 80px

**Title**: 36px, Gray 900, center, margin bottom 48px

**Grid**: 3 columns on desktop, single on mobile
**Gap**: 32px

**Each Type Card**:
- Center aligned
- **Icon Box**:
  - Size: 64px × 64px
  - Background: Gradient Purple 500 → Pink 600
  - Border Radius: 16px
  - Icon: 32px, white
  - Margin: Auto + 16px bottom
- **Title**: 20px, Gray 900, bold, margin bottom 12px
- **Description**: Gray 600

### Partner Benefits Grid
- **Layout**: 3 columns desktop, single mobile
- **Gap**: 32px
- **Margin Bottom**: 80px

**Each Benefit**:
- Center aligned
- **Icon Box**:
  - Size: 64px × 64px
  - Background: Purple 100 → Pink 100 gradient
  - Border Radius: 16px
  - Margin: Auto + 24px bottom
  - Hover: Scale 110% (300ms)
- **Title**: 20px, Gray 900, semibold, margin bottom 12px
- **Description**: Gray 600, line height relaxed

### Partnership Models Grid
- **Layout**: 2 columns desktop, single mobile
- **Gap**: 48px
- **Margin Bottom**: 64px

**Each Model Card**:
- **Background**: Gradient Gray 50 → White
- **Border**: 1px Gray 100, hover Purple 200
- **Border Radius**: 24px
- **Padding**: 32px
- **Hover**: Shadow XL (300ms)

**Header**:
- Display: Flex row, spacing 16px
- Margin Bottom: 24px
- **Icon Box**: 48px × 48px, Purple → Pink gradient, white icon 24px
- **Title**: 24px, Gray 900, bold

**Description**: Gray 600, line height relaxed, margin bottom 24px

**Features List**:
- Spacing: 12px
- Margin Bottom: 32px
- Each item:
  - Bullet: 8px circle, Purple 500
  - Text: Gray 700

**Button**:
- Width: Full
- Background: Gradient Purple 600 → Pink 600
- Hover: Purple 700 → Pink 700
- Border Radius: 12px
- Icon: ArrowRight, 20px

### Bottom CTA
- **Background**: Gradient Purple 600 → Pink 600
- **Border Radius**: 24px
- **Padding**: 48px
- **Text**: Center, white

**Title**: 36px, bold, margin bottom 16px
**Description**: 20px, Purple 100, max width 768px, margin bottom 32px

**Buttons** (2 side by side):
1. White background, Purple 600 text, hover Gray 100
2. Outline, white border + white 10% background, white text, hover white bg + Purple 600 text

---

## 8. NEWSLETTER SECTION

### Section Layout
- **Background**: Gradient Teal 50 → White → Cyan 50
- **Padding**: 96px vertical

### Container Card
- **Background**: Gradient Teal 500 → Cyan 600
- **Border Radius**: 24px
- **Overflow**: Hidden
- **Shadow**: 2XL
- **Layout**: 2 columns desktop, single mobile

#### Left Column - Content
- **Padding**: 48px mobile, 64px desktop
- **Color**: White

**Badge**:
- Background: White 20%
- Icon: Mail, 16px
- Text: "Stay Updated", 14px medium
- Border Radius: Full
- Padding: 8px horizontal, 16px vertical
- Margin Bottom: 24px

**Title**:
- Size: 36px (48px desktop)
- Font Weight: Bold
- Margin Bottom: 24px

**Description**:
- Size: 20px
- Color: Teal 100
- Max Width: 512px
- Margin Bottom: 32px

**Newsletter Form**:
- Display: Flex column mobile, row desktop
- Gap: 16px
- Max Width: 512px

**Email Input**:
- Flex: 1
- Padding: 16px horizontal, 24px vertical
- Border Radius: 12px
- Border: None
- Background: White 90%
- Text: Gray 900
- Placeholder: Gray 600
- Focus: White background, Teal 300 ring (2px)

**Submit Button**:
- Background: White
- Text: Teal 600
- Hover: Gray 100
- Padding: 16px horizontal, 32px vertical
- Border Radius: 12px
- Font Weight: Semibold
- Icon: ArrowRight, 20px
- Whitespace: No wrap

**Privacy Text**:
- Size: 14px
- Color: Teal 200
- Margin Top: 16px

**Stats Row**:
- Display: Flex row
- Spacing: 32px
- Margin Top: 32px
- **Each Stat**:
  - Value: 24px, bold, white
  - Label: 14px, Teal 200

#### Right Column - Image
- **Min Height**: 384px
- **Position**: Relative
- **Alignment**: Items end, justify center
- **Padding**: 32px

**Doctor Image**:
- Height: Full (max 384px)
- Width: Auto
- Object Fit: Contain

**Decorative Circles**:
- Circle 1: 80px, top right 32px, white 20%
- Circle 2: 48px, bottom left 32px, white 10%
- Circle 3: 24px, top middle left 32px, white 30%

---

## 9. FOOTER

### Section Layout
- **Background**: Gradient Gray 900 → Gray 800 → Gray 900
- **Color**: White
- **Padding**: 64px vertical

### Main Grid
- **Layout**: Single mobile, 2 tablet, 6 desktop
- **Gap**: 32px

#### Column 1 - Company Info (Spans 2 columns on desktop)

**Logo Section**:
- Display: Flex row
- Spacing: 16px
- Margin Bottom: 24px
- **Logo Container**: 64px × 64px, white background, rounded 12px, shadow large
- **Logo Image**: 48px height
- **Brand Text**: "Mediloop", 24px, bold, white

**Description**:
- Color: Gray 400
- Max Width: 448px
- Line Height: Relaxed
- Margin Bottom: 24px

**Contact Info**:
- Spacing: 12px vertical
- Margin Bottom: 24px
- Each item:
  - Icon: 20px, Teal 400 (Mail, Phone, MapPin)
  - Text: Gray 400

**Social Links Section**:
- Title: "Follow Us", Teal 400, semibold, margin bottom 16px
- **Social Icons**:
  - Grid: 4 icons horizontal
  - Spacing: 16px
  - Each: 40px × 40px, Gray 800 background, rounded 8px, hover Teal 600
  - Icons: Facebook, Twitter, Instagram, LinkedIn, 20px, white

**Secured Payment Section** (Next to social):
- Title: "Secured Payment", Teal 400, semibold, margin bottom 16px
- **Payment Icons**:
  - Grid: 5 icons horizontal
  - Spacing: 12px
  - Each: 48px × 32px, Gray 800 background, rounded corners
  - Types: CreditCard icon (Blue 400), "VISA" (Yellow 400), "MC" (Red 400), "stripe" (Purple 400), Shield (Green 400)

#### Column 2 - Company Links
- **Title**: "Company", Teal 400, semibold, margin bottom 16px
- **Links**:
  - Spacing: 12px vertical
  - Color: Gray 400
  - Hover: White
  - Transition: Colors
  - Items: About Us, Careers, Press, Blog

#### Column 3 - Support Links
- **Title**: "Support", Teal 400, semibold
- **Links**: Help Center, Safety, Guidelines, Contact Support

#### Column 4 - Legal Links
- **Title**: "Legal", Teal 400, semibold
- **Links**: Cookie Policy, Privacy Policy, Terms of Service, Legal Notices

#### Column 5 - Install App
- **Title**: "Install App", Teal 400, semibold
- **Links**: App Store, Google Play

### Bottom Section
- **Border Top**: 1px Gray 700
- **Padding Top**: 32px
- **Margin Top**: 48px

**Layout**: Flex row, space between, center aligned (column on mobile)

**Copyright**: "© 2024 Mediloop. All rights reserved.", Gray 400

**Bottom Links**:
- Display: Flex row
- Spacing: 24px
- Size: 14px
- Color: Gray 400
- Items: Privacy Policy, Terms of Service, Cookie Settings

---

## 10. COOKIE BANNER

### Layout
- **Position**: Fixed, bottom 24px, left/right 24px (desktop: left auto, right 24px, max width 448px)
- **Background**: White
- **Border**: 1px Gray 200
- **Border Radius**: 16px
- **Padding**: 24px
- **Shadow**: 2XL
- **Z-index**: 50

### Structure
- Display: Flex row
- Spacing: 16px

**Icon Box**:
- Size: 40px × 40px
- Background: Teal 100
- Border Radius: 12px
- Icon: Cookie, 20px, Teal 600
- Flex: Shrink 0

**Content**:
- Flex: 1
- Spacing: 16px vertical

**Title**: "Cookie Preferences", Gray 900, semibold, margin bottom 8px
**Description**: 14px, Gray 600, line height relaxed

**Buttons**:
- Display: Column mobile, row tablet
- Gap: 12px

1. **Accept Button**:
   - Background: Teal 600
   - Hover: Teal 700
   - Text: White
   - Size: Small
   - Border Radius: 8px
   - Text: "Accept All"

2. **Manage Button**:
   - Variant: Outline
   - Border: Gray 300
   - Text: Gray 700
   - Hover: Gray 50 background
   - Text: "Manage Preferences"

**Close Button**:
- Position: Top right of content
- Color: Gray 400
- Hover: Gray 600
- Icon: X, 20px
- Transition: Colors

---

## 📱 Responsive Breakpoints

### Mobile
- **< 640px (sm)**
- Single column layouts
- Stack all grids vertically
- Reduce padding and font sizes
- Hide decorative elements
- Collapse navigation to hamburger

### Tablet
- **640px - 1024px (md/lg)**
- 2 column grids where applicable
- Medium padding
- Show some decorative elements
- May show horizontal navigation

### Desktop
- **>= 1024px (lg/xl)**
- Full multi-column layouts
- Maximum padding
- All decorative elements visible
- Full horizontal navigation
- Side-by-side content layouts

### Specific Component Breakpoints

#### Header
- < 1024px: Show mobile menu
- >= 1024px: Show full navigation

#### Hero Carousel
- Mobile: Stack content, hide mini card
- Desktop: 2 column grid, show mini card

#### Features
- Mobile: Single column, image first
- Desktop: 2 columns, zigzag pattern

#### Testimonials
- Mobile: 1 card visible
- Desktop: 3 cards visible

#### Stats
- Mobile: 1 column
- Tablet: 2 columns
- Desktop: 4 columns

#### Steps
- Mobile: 1 column, no connecting lines
- Desktop: 3 columns, connecting lines

---

## ✨ Animations & Interactions

### Global Transitions
- **Default Duration**: 300ms
- **Easing**: ease-in-out

### Hover Effects

#### Cards
- **Shadow**: Increase from large to 2XL
- **Transform**: Translate Y -8px
- **Duration**: 500ms

#### Buttons
- **Background**: Darken by one shade
- **Scale**: 105% (for some CTAs)
- **Shadow**: Increase

#### Icons in Buttons
- **ArrowRight**: Translate X by 4px
- **Duration**: 300ms

#### Images
- **Scale**: 110%
- **Duration**: 500ms

### Loading Animations

#### Hero Carousel Progress
- **Ring Fill**: Linear progress over 10 seconds
- **Auto Advance**: Next slide at 100%
- **Reset**: On manual navigation

#### Stats Carousel
- **Animation**: Infinite scroll left
- **Duration**: 20 seconds
- **Easing**: Linear

### Entrance Animations (Recommended)
- **Fade In**: Opacity 0 → 1, 500ms
- **Slide Up**: Translate Y 20px → 0, 500ms
- **Stagger**: 100ms delay between items

### Micro-interactions
- **Input Focus**: Ring animation (2px, colored)
- **Checkbox/Radio**: Scale 105%
- **Dropdown**: Fade in with slide down
- **Toast/Notification**: Slide in from bottom-right

---

## 🖼️ Assets & Images

### Logo
- **Mediloop Logo**: Use provided PNG asset
- **Height**: 64px in header, 48px in footer
- **Format**: PNG with transparency

### Hero Carousel Images

#### Slide 1 - Healthcare
- **Search**: "doctor patient consultation healthcare"
- **Style**: Professional medical consultation
- **Aspect**: Landscape, person-focused

#### Slide 2 - Wearables
- **Search**: "athlete fitness tracker smartwatch workout"
- **Style**: Active person with wearable device
- **Aspect**: Landscape, action shot

#### Slide 3 - Medication
- **Search**: "happy elderly couple smiling home"
- **Style**: Warm, comfortable home setting
- **Aspect**: Landscape, lifestyle

#### Slide 4 - Delivery Montage (4 images)
1. **Pharmacist**: "pharmacist white coat counter shelves" - Professional pharmacy interior
2. **Package**: "medical package parcel box" - Healthcare packaging
3. **Transit**: "delivery driver vehicle" - Delivery in progress
4. **Delivered**: "delivery man package front door" - Final delivery

### Features Section Images (6 images)
1. **Expert Consultations**: Doctor-patient consultation
2. **Fast Delivery**: Delivery service
3. **Secure & Private**: Security/privacy concept
4. **24/7 Support**: Customer support
5. **Personalized Care**: Personal healthcare
6. **Digital First**: Mobile app/technology

### Newsletter Section
- **Doctor Image**: Full-body friendly doctor, isolated or minimal background
- **Max Height**: 384px
- **Style**: Professional but approachable

### Testimonials (5 avatars)
- **Size**: 48px × 48px circles
- **Style**: Professional headshots
- **People**: Mix of doctors, patients, pharmacists
- **Quality**: High resolution, good lighting

### Image Specifications
- **Format**: JPG for photos, PNG for graphics with transparency
- **Resolution**: 2x for retina (1080px minimum width for hero images)
- **Optimization**: Compressed for web
- **Alt Text**: Always include descriptive alt text

---

## 📝 Content Guidelines

### Tone of Voice
- Professional yet approachable
- Clear and concise
- Patient-focused
- Trust-building
- Empathetic

### Headings
- Action-oriented when possible
- Benefit-driven
- Scannable
- Use active voice

### Body Copy
- Short paragraphs (2-3 lines max)
- Bullet points for features
- Clear calls-to-action
- Avoid medical jargon

### Numbers & Stats
- Use "+" for "over" (250K+)
- Round large numbers
- Show growth percentages
- Include context

---

## 🎯 Design Principles

### Accessibility
- **Contrast Ratio**: Minimum 4.5:1 for text
- **Interactive Elements**: Minimum 44px touch target
- **Focus States**: Visible keyboard focus (ring)
- **Alt Text**: For all images
- **Semantic HTML**: Proper heading hierarchy

### Visual Hierarchy
- **Primary CTA**: Teal 600 background, most prominent
- **Secondary CTA**: Outline or ghost style
- **Tertiary**: Text links
- **Size**: Larger = more important

### Consistency
- **Spacing**: Use 4px/8px grid system
- **Border Radius**: Consistent (lg, xl, 2xl, 3xl, full)
- **Shadows**: Progressive (sm → md → lg → xl → 2xl)
- **Colors**: Stick to defined palette

### White Space
- Generous padding around sections
- Breathing room between elements
- Don't overcrowd
- Use margins to create rhythm

---

## 🔄 Interactive States

### Buttons
- **Default**: Colored background
- **Hover**: Darker shade + shadow
- **Active**: Even darker + inner shadow
- **Disabled**: 50% opacity, no pointer
- **Focus**: Ring outline (2px offset)

### Links
- **Default**: Colored text
- **Hover**: Darker shade
- **Visited**: Same as default (healthcare context)
- **Focus**: Underline + ring

### Form Inputs
- **Default**: Border Gray 300
- **Hover**: Border Gray 400
- **Focus**: Border colored + ring (2px)
- **Error**: Border Red 500 + ring
- **Disabled**: Background Gray 100, no pointer

### Cards
- **Default**: Shadow medium
- **Hover**: Shadow large, translate up
- **Active**: Shadow small, scale down slightly

---

## 📐 Grid System

### 12-Column Grid (Desktop)
- **Container**: 1280px max width
- **Gutter**: 32px
- **Columns**: 12 equal width
- **Margins**: 32px left/right

### 4-Column Grid (Tablet)
- **Container**: 100% with padding
- **Gutter**: 24px
- **Margins**: 24px left/right

### Single Column (Mobile)
- **Container**: 100% with padding
- **Margins**: 16px left/right

---

## 🎨 Gradient Recipes

All gradients use "to bottom right" (diagonal) direction unless specified:

### Brand Gradients
- **Primary**: `#14B8A6 → #06B6D4` (Teal → Cyan)
- **Secondary**: `#3B82F6 → #6366F1` (Blue → Indigo)

### Feature Gradients
- **Teal**: `#2DD4BF → #06B6D4`
- **Blue**: `#60A5FA → #6366F1`
- **Green**: `#34D399 → #14B8A6`
- **Purple**: `#C084FC → #EC4899`
- **Pink**: `#FB7185 → #FB923C`
- **Indigo**: `#818CF8 → #A78BFA`

### Background Gradients
- **Light Teal**: `#F0FDFA → #FFFFFF → #ECFEFF` (3 stops)
- **Gray**: `#F9FAFB → #FFFFFF`
- **Dark**: `#111827 → #1F2937 → #111827` (3 stops)

### Overlay Gradients
- **Dark Overlay**: `rgba(17, 24, 39, 0.6) → rgba(17, 24, 39, 0.3) → transparent` (3 stops, left to right)
- **Bottom Fade**: `transparent → #FFFFFF` (bottom to top)
- **Black Fade**: `rgba(0, 0, 0, 0.8) → transparent` (bottom to top)

---

## ✅ Final Checklist for Figma Designer

### Setup
- [ ] Create artboards for mobile (375px), tablet (768px), desktop (1440px)
- [ ] Set up color styles from palette
- [ ] Create text styles for all font sizes/weights
- [ ] Set up effect styles for shadows and blurs
- [ ] Create component library for reusable elements

### Components to Create
- [ ] Buttons (primary, secondary, outline, ghost)
- [ ] Input fields (default, focus, error states)
- [ ] Cards (various types)
- [ ] Icons (or use Lucide React icon references)
- [ ] Badges
- [ ] Navigation menu
- [ ] Footer link sections

### Pages/Frames
- [ ] Desktop homepage (1440px width)
- [ ] Tablet homepage (768px width)
- [ ] Mobile homepage (375px width)
- [ ] Component library page

### Interactions (Optional in Figma)
- [ ] Carousel navigation prototype
- [ ] Hover states on buttons/cards
- [ ] Mobile menu open/close
- [ ] Form focus states

### Export
- [ ] Export all custom images at 2x resolution
- [ ] Provide SVG exports for icons
- [ ] Create design handoff with specs
- [ ] Document any custom animations

---

## 📞 Questions?

If you need clarification on any design element, refer back to the implemented React code or ask for specific measurements, colors, or interactions.

**Key Files to Reference**:
- `/styles/globals.css` - Color tokens and utilities
- `/components/*.tsx` - All component implementations
- React code shows exact spacing, sizing, and interaction patterns

---

**Document Version**: 1.0
**Last Updated**: October 24, 2025
**Project**: Mediloop Homepage Redesign
