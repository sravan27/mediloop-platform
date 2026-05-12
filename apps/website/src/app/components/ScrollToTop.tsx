import { useState, useEffect } from "react";
import { ChevronUp } from "lucide-react";
import { useLocation } from "react-router-dom";

export function ScrollToTop() {
  const location = useLocation();

  // Scroll to top on route change, but NOT if there's a hash anchor
  useEffect(() => {
    if (!location.hash) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash]);
  const [isVisible, setIsVisible] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Show button when page is scrolled down and calculate scroll progress
  useEffect(() => {
    const toggleVisibility = () => {
      const scrolled = window.scrollY;
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = (scrolled / scrollHeight) * 100;

      if (scrolled > 100) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }

      setScrollProgress(Math.min(progress, 100));
    };

    window.addEventListener("scroll", toggleVisibility);
    // Call once on mount to set initial state
    toggleVisibility();

    return () => window.removeEventListener("scroll", toggleVisibility);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Circle properties for the progress ring
  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - scrollProgress / 100);

  return (
    <button
      onClick={scrollToTop}
      className={`fixed bottom-8 right-8 h-14 w-14 rounded-full bg-teal-600 hover:bg-teal-700 text-white shadow-lg hover:shadow-xl transition-all duration-300 group flex items-center justify-center ${
        isVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      style={{ zIndex: 40 }}
      aria-label="Scroll to top"
    >
      {/* Progress Circle */}
      <svg 
        className="absolute inset-0 -rotate-90 pointer-events-none"
        width="56"
        height="56"
        viewBox="0 0 56 56"
      >
        {/* Background circle */}
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="3"
        />
        {/* Progress circle */}
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ 
            transition: 'stroke-dashoffset 0.1s linear'
          }}
        />
      </svg>

      {/* Arrow Icon */}
      <ChevronUp className="h-7 w-7 group-hover:-translate-y-1 transition-transform duration-300 relative z-10" />
    </button>
  );
}