export function DeliveryJourneyMontage() {
  const panels = [
    {
      image: "https://images.unsplash.com/photo-1671108503276-1d3d5ab23a3a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjaXN0JTIwd2hpdGUlMjBjb2F0JTIwY291bnRlciUyMHNoZWx2ZXN8ZW58MXx8fHwxNzYxMjcyMTQxfDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      label: "1. Pharmacist Receives",
      bgGradient: "from-orange-500/90 to-amber-500/90"
    },
    {
      image: "https://images.unsplash.com/photo-1623668192062-a4053bb17064?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtZWRpY2FsJTIwcGFja2FnZSUyMHBhcmNlbCUyMGJveHxlbnwxfHx8fDE3NjEyNzEwOTR8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      label: "2. Package Ready",
      bgGradient: "from-amber-500/90 to-yellow-500/90"
    },
    {
      image: "https://images.unsplash.com/photo-1676579046732-b11611728f01?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkZWxpdmVyeSUyMGRyaXZlciUyMHZlaGljbGV8ZW58MXx8fHwxNzYxMjcxMDk2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      label: "3. On the Way",
      bgGradient: "from-yellow-500/90 to-orange-500/90"
    },
    {
      image: "https://images.unsplash.com/photo-1545591841-4a97f1da8d1f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkZWxpdmVyeSUyMG1hbiUyMHBhY2thZ2UlMjBmcm9udCUyMGRvb3J8ZW58MXx8fHwxNzYxMjcxMDk3fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      label: "4. Delivered",
      bgGradient: "from-orange-600/90 to-amber-600/90"
    }
  ];

  return (
    <div className="grid grid-cols-2 gap-1 sm:gap-2 w-full h-full">
      {panels.map((panel, index) => (
        <div key={index} className="relative group overflow-hidden">
          {/* Panel Image */}
          <img
            src={panel.image}
            alt={panel.label}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
          />
          
          {/* Overlay with gradient and label */}
          <div className={`absolute inset-0 bg-gradient-to-br ${panel.bgGradient} opacity-20 group-hover:opacity-30 transition-opacity duration-300`}></div>
          
          {/* Label */}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3 sm:p-4 md:p-6">
            <p className="text-white text-sm sm:text-base md:text-lg lg:text-xl font-semibold drop-shadow-lg">
              {panel.label}
            </p>
          </div>

          {/* Step number badge */}
          <div className="absolute top-3 right-3 sm:top-4 sm:right-4 md:top-6 md:right-6 w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-lg">
            <span className="text-orange-600 font-bold text-sm sm:text-base md:text-lg">{index + 1}</span>
          </div>
        </div>
      ))}
    </div>
  );
}