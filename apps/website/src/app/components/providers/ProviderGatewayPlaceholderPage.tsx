import { useLanguage } from "../../contexts/LanguageContext";

interface ProviderGatewayPlaceholderPageProps {
  titleKey: string;
  descriptionKey: string;
}

/** Empty gateway shell — content ships in later P-UX PRs. */
export function ProviderGatewayPlaceholderPage({
  titleKey,
  descriptionKey,
}: ProviderGatewayPlaceholderPageProps) {
  const { t } = useLanguage();

  return (
    <section className="min-h-[60vh] bg-gradient-to-br from-slate-50 via-white to-teal-50/40 py-24">
      <div className="max-w-3xl mx-auto px-6 lg:px-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-600 mb-3">
          {t("providerGateway.eyebrow")}
        </p>
        <h1 className="text-4xl font-bold text-gray-900 mb-4">{t(titleKey)}</h1>
        <p className="text-lg text-gray-600">{t(descriptionKey)}</p>
      </div>
    </section>
  );
}
