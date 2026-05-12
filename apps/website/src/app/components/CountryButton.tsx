import { useState, useEffect } from "react";
import { Button } from "./ui/button";
import { CountrySelector } from "./CountrySelector";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/tooltip";
import { FlagIcon } from "./FlagIcon";

const countries = {
  LU: { name: "Luxembourg", flag: "🇱🇺" },
  FR: { name: "France", flag: "🇫🇷" }
};

export function CountryButton() {
  const [currentCountry, setCurrentCountry] = useState<string>("LU");
  const [selectorOpen, setSelectorOpen] = useState(false);

  // Load current country from localStorage
  useEffect(() => {
    const storedCountry = localStorage.getItem("mediloop_country");
    if (storedCountry) {
      setCurrentCountry(storedCountry);
    }
  }, []);

  const handleCountrySelected = (country: string) => {
    setCurrentCountry(country);
    setSelectorOpen(false);
    // Optionally reload the page to apply changes
    // window.location.reload();
  };

  const country = countries[currentCountry as keyof typeof countries] || countries.LU;

  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              className="text-gray-700 hover:text-teal-600 hover:bg-teal-50 px-3 py-2 rounded-lg"
              onClick={() => setSelectorOpen(true)}
            >
              <FlagIcon code={currentCountry} className="w-6 h-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent 
            className="bg-gradient-to-r from-teal-500 to-cyan-600 text-white border-0 px-4 py-2 rounded-lg"
            style={{
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.2)'
            }}
            arrowClassName="fill-teal-500"
            sideOffset={8}
          >
            <p className="font-medium">{country.name}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      
      <CountrySelector 
        open={selectorOpen} 
        onCountrySelected={handleCountrySelected}
        onOpenChange={setSelectorOpen}
      />
    </>
  );
}