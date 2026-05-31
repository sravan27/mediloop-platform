import { useLocation } from "react-router-dom";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import {
  getCareersAppUrlForWebsitePath,
  getDevelopersAppUrlForWebsitePath,
  getMarketplaceAppUrlForWebsitePath,
} from "../../lib/legacyAppRedirects";

type PublicAppTransitionProps = {
  appName: "developers" | "careers" | "marketplace";
  title: string;
  description: string;
  resolveTargetUrl: (pathname: string) => string;
  testId: string;
};

export function PublicAppTransitionPage({
  appName,
  title,
  description,
  resolveTargetUrl,
  testId,
}: PublicAppTransitionProps) {
  const location = useLocation();
  const targetUrl = resolveTargetUrl(location.pathname);

  return (
    <main
      className="mx-auto flex min-h-[60vh] max-w-2xl items-center px-6 py-16"
      data-testid={testId}
    >
      <Card className="w-full p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-teal-600">
          {appName}.mediloop.com
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-gray-900">{title}</h1>
        <p className="mt-4 text-sm text-gray-600">{description}</p>
        <p className="mt-4 text-xs text-gray-500">
          Legacy website route:{" "}
          <code className="rounded bg-gray-100 px-1">{location.pathname}</code>
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button asChild>
            <a href={targetUrl} data-testid={`${testId}-continue-link`}>
              Continue to {appName} app
            </a>
          </Button>
        </div>
      </Card>
    </main>
  );
}

export function DevelopersTransitionPage() {
  return (
    <PublicAppTransitionPage
      appName="developers"
      title="Developer docs moved"
      description="Supplier API documentation, changelog, and developer platform content now live on the dedicated developers app. The marketing website keeps a redirect during transition."
      resolveTargetUrl={getDevelopersAppUrlForWebsitePath}
      testId="website-developers-transition"
    />
  );
}

export function CareersTransitionPage() {
  return (
    <PublicAppTransitionPage
      appName="careers"
      title="Careers moved"
      description="Open roles and candidate sign-in now live on the dedicated careers app. Job applications on the website redirect here during transition."
      resolveTargetUrl={getCareersAppUrlForWebsitePath}
      testId="website-careers-transition"
    />
  );
}

export function JobDetailsTransitionPage() {
  const location = useLocation();
  return (
    <PublicAppTransitionPage
      appName="careers"
      title="Job details moved"
      description="Job listings and details are canonical on careers.mediloop.com. Apply and track applications from the careers app."
      resolveTargetUrl={() => getCareersAppUrlForWebsitePath(location.pathname)}
      testId="website-job-transition"
    />
  );
}

export function JobApplicationTransitionPage() {
  const location = useLocation();
  return (
    <PublicAppTransitionPage
      appName="careers"
      title="Job application moved"
      description="The multi-step application form and candidate account creation now live on the careers app."
      resolveTargetUrl={() => getCareersAppUrlForWebsitePath(location.pathname)}
      testId="website-job-apply-transition"
    />
  );
}

export function MarketplaceTransitionPage() {
  return (
    <PublicAppTransitionPage
      appName="marketplace"
      title="Products moved"
      description="Public product discovery now lives on the dedicated marketplace app. Browse eligible OTC, wellness, and parapharmacy listings there during transition."
      resolveTargetUrl={getMarketplaceAppUrlForWebsitePath}
      testId="website-marketplace-transition"
    />
  );
}

export function ProductDetailTransitionPage() {
  const location = useLocation();
  return (
    <PublicAppTransitionPage
      appName="marketplace"
      title="Product details moved"
      description="Product detail pages are canonical on the marketplace app. Prescription medicines are not sold on the public storefront."
      resolveTargetUrl={() => getMarketplaceAppUrlForWebsitePath(location.pathname)}
      testId="website-product-detail-transition"
    />
  );
}
