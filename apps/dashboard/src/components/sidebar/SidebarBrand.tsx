import { getWebsiteHomeUrl } from "@/lib/websiteHomeUrl";

/** Single lockup asset — links to the public marketing site home page. */
const SidebarBrand = () => {
  const websiteHome = getWebsiteHomeUrl();

  return (
    <div className="border-b border-slate-100/80 px-4 py-4">
      <a
        href={websiteHome}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-mediloop-purple/30 rounded-sm"
        aria-label="Mediloop home — go to website"
      >
        <img
          src="/images/mediloop-lockup.svg"
          alt="Mediloop"
          className="h-8 w-auto max-w-[min(100%,220px)] object-left object-contain"
        />
      </a>
    </div>
  );
};

export default SidebarBrand;
