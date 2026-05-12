
import React from "react";

interface SidebarSectionProps {
  title: string;
  children: React.ReactNode;
}

const SidebarSection = ({ title, children }: SidebarSectionProps) => {
  return (
    <div className="mb-6">
      <p className="mb-5 px-0 text-left text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
        {title}
      </p>
      <nav className="space-y-2">{children}</nav>
    </div>
  );
};

export default SidebarSection;
