import { Link } from "react-router-dom";

/** Single lockup asset — no card chrome or shadow (matches chat-app reference). */
const SidebarBrand = () => {
  return (
    <div className="border-b border-slate-100/80 px-4 py-4">
      <Link to="/dashboard" className="block outline-none focus-visible:ring-2 focus-visible:ring-mediloop-purple/30 rounded-sm">
        <img
          src="/images/mediloop-lockup.svg"
          alt="Mediloop"
          className="h-8 w-auto max-w-[min(100%,220px)] object-left object-contain"
        />
      </Link>
    </div>
  );
};

export default SidebarBrand;
