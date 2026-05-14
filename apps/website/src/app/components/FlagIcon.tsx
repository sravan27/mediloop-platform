interface FlagIconProps {
  code: string;
  className?: string;
}

export function FlagIcon({ code, className = "w-6 h-4" }: FlagIconProps) {
  // Map country/language codes to flag SVGs
  const flagMap: Record<string, JSX.Element> = {
    'GB': (
      <svg className={className} viewBox="0 0 60 30" xmlns="http://www.w3.org/2000/svg">
        <clipPath id="s"><path d="M0,0 v30 h60 v-30 z"/></clipPath>
        <clipPath id="t"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z"/></clipPath>
        <g clipPath="url(#s)">
          <path d="M0,0 v30 h60 v-30 z" fill="#012169"/>
          <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6"/>
          <path d="M0,0 L60,30 M60,0 L0,30" clipPath="url(#t)" stroke="#C8102E" strokeWidth="4"/>
          <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10"/>
          <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6"/>
        </g>
      </svg>
    ),
    'FR': (
      <svg className={className} viewBox="0 0 900 600" xmlns="http://www.w3.org/2000/svg">
        <rect width="900" height="600" fill="#ED2939"/>
        <rect width="600" height="600" fill="#fff"/>
        <rect width="300" height="600" fill="#002395"/>
      </svg>
    ),
    'DE': (
      <svg className={className} viewBox="0 0 5 3" xmlns="http://www.w3.org/2000/svg">
        <rect id="black_stripe" width="5" height="3" y="0" x="0" fill="#000"/>
        <rect id="red_stripe" width="5" height="2" y="1" x="0" fill="#D00"/>
        <rect id="gold_stripe" width="5" height="1" y="2" x="0" fill="#FFCE00"/>
      </svg>
    ),
    'PT': (
      <svg className={className} viewBox="0 0 600 400" xmlns="http://www.w3.org/2000/svg">
        <rect width="600" height="400" fill="#FF0000"/>
        <rect width="240" height="400" fill="#006600"/>
        <circle cx="240" cy="200" r="80" fill="#FFFF00" stroke="#0000FF" strokeWidth="8"/>
      </svg>
    ),
    'LU': (
      <svg className={className} viewBox="0 0 5 3" xmlns="http://www.w3.org/2000/svg">
        <rect width="5" height="3" fill="#00A1DE"/>
        <rect width="5" height="2" fill="#FFF"/>
        <rect width="5" height="1" fill="#ED2939"/>
      </svg>
    ),
    'NL': (
      <svg className={className} viewBox="0 0 9 6" xmlns="http://www.w3.org/2000/svg">
        <rect width="9" height="6" fill="#21468B"/>
        <rect width="9" height="4" fill="#FFF"/>
        <rect width="9" height="2" fill="#AE1C28"/>
      </svg>
    ),
    'ES': (
      <svg className={className} viewBox="0 0 750 500" xmlns="http://www.w3.org/2000/svg">
        <rect width="750" height="500" fill="#AA151B"/>
        <rect width="750" height="250" y="125" fill="#F1BF00"/>
      </svg>
    ),
    'IT': (
      <svg className={className} viewBox="0 0 3 2" xmlns="http://www.w3.org/2000/svg">
        <rect width="3" height="2" fill="#CE2B37"/>
        <rect width="2" height="2" fill="#FFF"/>
        <rect width="1" height="2" fill="#009246"/>
      </svg>
    ),
  };

  // Map language codes to country codes
  const languageToCountry: Record<string, string> = {
    'en': 'GB',
    'fr': 'FR',
    'de': 'DE',
    'pt': 'PT',
    'lu': 'LU',
    'nl': 'NL',
    'es': 'ES',
    'it': 'IT',
  };

  const countryCode = languageToCountry[code] || code.toUpperCase();
  
  return flagMap[countryCode] || (
    <div className={`${className} bg-gray-200 rounded flex items-center justify-center text-xs`}>
      {countryCode}
    </div>
  );
}
