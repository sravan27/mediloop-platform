import { ArrowRight, LogIn, HandshakeIcon } from "lucide-react";
import { Button } from "../ui/button";
import { useLanguage } from "../../contexts/LanguageContext";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

export function SupplierPortalEntryPage() {
  const { t } = useLanguage();
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <section className="min-h-[70vh] bg-gradient-to-br from-slate-50 via-white to-violet-50/50 py-24">
      <div className="max-w-4xl mx-auto px-6 lg:px-8">
        <div className="text-center mb-12">
          <p className="text-sm font-semibold uppercase tracking-wide text-violet-600 mb-3">
            {t("providerGateway.eyebrow")}
          </p>
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            {t("providerGateway.supplierPortalTitle")}
          </h1>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            {t("providerGateway.supplierPortalIntro")}
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 max-w-3xl mx-auto">
          <div className="rounded-2xl border-2 border-violet-100 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-semibold text-gray-900 mb-2">
              {t("providerGateway.existingPartnerTitle")}
            </h2>
            <p className="text-gray-600 mb-6 text-sm">
              {t("providerGateway.existingPartnerDesc")}
            </p>
            <Button
              className="w-full bg-violet-600 hover:bg-violet-700 text-white"
              onClick={() => {
                window.location.href = supplierLoginUrl;
              }}
            >
              <LogIn className="w-4 h-4 mr-2" />
              {t("providerGateway.signInSupplierPortal")}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>

          <div className="rounded-2xl border-2 border-teal-100 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-semibold text-gray-900 mb-2">
              {t("providerGateway.newProviderTitle")}
            </h2>
            <p className="text-gray-600 mb-6 text-sm">
              {t("providerGateway.newProviderDesc")}
            </p>
            <Button
              variant="outline"
              className="w-full border-2 border-teal-600 text-teal-700 hover:bg-teal-50"
              onClick={() => {
                window.location.href = "#/become-partner";
              }}
            >
              <HandshakeIcon className="w-4 h-4 mr-2" />
              {t("providerGateway.applyPartnership")}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>

        <p className="text-center text-sm text-gray-500 mt-10 max-w-xl mx-auto">
          {t("providerGateway.supplierProvisionNote")}
        </p>
      </div>
    </section>
  );
}
