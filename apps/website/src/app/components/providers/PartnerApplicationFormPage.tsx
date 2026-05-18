import { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle, Handshake, Loader2 } from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Checkbox } from "../ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { useLanguage } from "../../contexts/LanguageContext";
import {
  COMPANY_SIZE_OPTIONS,
  EMPTY_PARTNER_APPLICATION_FORM,
  PARTNER_BUSINESS_TYPES,
  PARTNERSHIP_INTERESTS,
  validatePartnerApplicationForm,
  type PartnerApplicationFormState,
} from "../../../lib/partnerApplication/constants.ts";
import { submitPartnerApplication } from "../../../lib/partnerApplication/partnerApplicationsApi.ts";
import { MediloopApiError } from "../../../modules/ecommerce/lib/mediloopApi.ts";

export function PartnerApplicationFormPage() {
  const { t } = useLanguage();
  const [form, setForm] = useState<PartnerApplicationFormState>(
    EMPTY_PARTNER_APPLICATION_FORM,
  );
  const [fieldErrors, setFieldErrors] = useState<Set<string>>(new Set());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const update = <K extends keyof PartnerApplicationFormState>(
    key: K,
    value: PartnerApplicationFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const toggleInterest = (value: string, checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      partnershipInterests: checked
        ? [...prev.partnershipInterests, value]
        : prev.partnershipInterests.filter((v) => v !== value),
    }));
    setFieldErrors((prev) => {
      const next = new Set(prev);
      next.delete("partnershipInterests");
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const errors = validatePartnerApplicationForm(form);
    if (errors.length > 0) {
      setFieldErrors(new Set(errors));
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await submitPartnerApplication(form);
      setSubmittedId(result.id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      if (err instanceof MediloopApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError(t("partnerApplication.submitError"));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedId) {
    return (
      <section className="min-h-[70vh] bg-gradient-to-br from-purple-50 via-white to-teal-50 py-24">
        <div className="max-w-xl mx-auto px-6 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-teal-100 text-teal-600 mb-6">
            <CheckCircle className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-4">
            {t("partnerApplication.successTitle")}
          </h1>
          <p className="text-gray-600 mb-8">{t("partnerApplication.successBody")}</p>
          <p className="text-sm text-gray-500 mb-8">
            {t("partnerApplication.referenceLabel")}: {submittedId}
          </p>
          <Button
            className="bg-teal-600 hover:bg-teal-700 text-white"
            onClick={() => {
              window.location.href = "#/";
            }}
          >
            {t("partnerApplication.backHome")}
          </Button>
        </div>
      </section>
    );
  }

  const err = (field: string) =>
    fieldErrors.has(field) ? (
      <p className="text-sm text-red-600 mt-1">{t("partnerApplication.fieldRequired")}</p>
    ) : null;

  return (
    <div className="bg-white">
      <section className="bg-gradient-to-br from-purple-50 via-pink-50 to-violet-50 py-16 border-b border-purple-100">
        <div className="max-w-3xl mx-auto px-6 lg:px-8">
          <a
            href="#/become-partner"
            className="inline-flex items-center text-sm text-purple-700 hover:text-purple-900 mb-6"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            {t("partnerApplication.backToPartnerPage")}
          </a>
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 text-white flex items-center justify-center shrink-0">
              <Handshake className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                {t("partnerApplication.title")}
              </h1>
              <p className="text-lg text-gray-600 mt-2">
                {t("partnerApplication.subtitle")}
              </p>
              <p className="text-sm text-purple-800/80 mt-3">
                {t("partnerApplication.notSignupNote")}
              </p>
            </div>
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="max-w-3xl mx-auto px-6 lg:px-8 py-12 space-y-10">
        {submitError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800 text-sm">
            {submitError}
          </div>
        )}

        <Card className="p-8 border-2 border-gray-100 shadow-sm space-y-6">
          <h2 className="text-xl font-semibold text-gray-900">
            {t("partnerApplication.sectionCompany")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="companyName">{t("partnerApplication.companyName")} *</Label>
              <Input
                id="companyName"
                value={form.companyName}
                onChange={(e) => update("companyName", e.target.value)}
                className="mt-1"
              />
              {err("companyName")}
            </div>
            <div>
              <Label>{t("partnerApplication.businessTypeLabel")} *</Label>
              <Select
                value={form.businessType}
                onValueChange={(v) => update("businessType", v)}
              >
                <SelectTrigger className="mt-1 w-full">
                  <SelectValue placeholder={t("partnerApplication.selectPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {PARTNER_BUSINESS_TYPES.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {t(opt.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {err("businessType")}
            </div>
            <div>
              <Label htmlFor="country">{t("partnerApplication.country")} *</Label>
              <Input
                id="country"
                value={form.country}
                onChange={(e) => update("country", e.target.value)}
                className="mt-1"
              />
              {err("country")}
            </div>
            <div>
              <Label htmlFor="website">{t("partnerApplication.website")}</Label>
              <Input
                id="website"
                type="url"
                value={form.website}
                onChange={(e) => update("website", e.target.value)}
                className="mt-1"
                placeholder="https://"
              />
            </div>
            <div>
              <Label>{t("partnerApplication.companySize")}</Label>
              <Select
                value={form.companySize}
                onValueChange={(v) => update("companySize", v)}
              >
                <SelectTrigger className="mt-1 w-full">
                  <SelectValue placeholder={t("partnerApplication.selectOptional")} />
                </SelectTrigger>
                <SelectContent>
                  {COMPANY_SIZE_OPTIONS.map((size) => (
                    <SelectItem key={size} value={size}>
                      {size} {t("partnerApplication.employees")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </Card>

        <Card className="p-8 border-2 border-gray-100 shadow-sm space-y-6">
          <h2 className="text-xl font-semibold text-gray-900">
            {t("partnerApplication.sectionContact")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="firstName">{t("partnerApplication.firstName")} *</Label>
              <Input
                id="firstName"
                value={form.firstName}
                onChange={(e) => update("firstName", e.target.value)}
                className="mt-1"
              />
              {err("firstName")}
            </div>
            <div>
              <Label htmlFor="lastName">{t("partnerApplication.lastName")} *</Label>
              <Input
                id="lastName"
                value={form.lastName}
                onChange={(e) => update("lastName", e.target.value)}
                className="mt-1"
              />
              {err("lastName")}
            </div>
            <div>
              <Label htmlFor="businessEmail">{t("partnerApplication.businessEmail")} *</Label>
              <Input
                id="businessEmail"
                type="email"
                value={form.businessEmail}
                onChange={(e) => update("businessEmail", e.target.value)}
                className="mt-1"
              />
              {err("businessEmail")}
            </div>
            <div>
              <Label htmlFor="phoneNumber">{t("partnerApplication.phoneNumber")}</Label>
              <Input
                id="phoneNumber"
                value={form.phoneNumber}
                onChange={(e) => update("phoneNumber", e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="jobTitle">{t("partnerApplication.jobTitle")}</Label>
              <Input
                id="jobTitle"
                value={form.jobTitle}
                onChange={(e) => update("jobTitle", e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
        </Card>

        <Card className="p-8 border-2 border-gray-100 shadow-sm space-y-4">
          <h2 className="text-xl font-semibold text-gray-900">
            {t("partnerApplication.sectionInterests")}
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {PARTNERSHIP_INTERESTS.map((item) => (
              <label
                key={item.value}
                className="flex items-start gap-3 rounded-lg border border-gray-200 p-3 hover:border-purple-200 cursor-pointer"
              >
                <Checkbox
                  checked={form.partnershipInterests.includes(item.value)}
                  onCheckedChange={(c) => toggleInterest(item.value, c === true)}
                />
                <span className="text-sm text-gray-700">{t(item.labelKey)}</span>
              </label>
            ))}
          </div>
          {err("partnershipInterests")}
        </Card>

        <Card className="p-8 border-2 border-gray-100 shadow-sm space-y-4">
          <h2 className="text-xl font-semibold text-gray-900">
            {t("partnerApplication.sectionOverview")}
          </h2>
          <div>
            <Label htmlFor="productsServicesDescription">
              {t("partnerApplication.productsDescription")} *
            </Label>
            <Textarea
              id="productsServicesDescription"
              rows={6}
              value={form.productsServicesDescription}
              onChange={(e) =>
                update("productsServicesDescription", e.target.value)}
              className="mt-1"
            />
            {err("productsServicesDescription")}
          </div>
        </Card>

        <Card className="p-8 border-2 border-gray-100 shadow-sm space-y-6">
          <h2 className="text-xl font-semibold text-gray-900">
            {t("partnerApplication.sectionOptional")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>{t("partnerApplication.suppliesPharmacies")}</Label>
              <Select
                value={form.suppliesPharmacies}
                onValueChange={(v) =>
                  update("suppliesPharmacies", v as "" | "yes" | "no")}
              >
                <SelectTrigger className="mt-1 w-full">
                  <SelectValue placeholder={t("partnerApplication.selectOptional")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">{t("partnerApplication.yes")}</SelectItem>
                  <SelectItem value="no">{t("partnerApplication.no")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("partnerApplication.apiAccessRequired")}</Label>
              <Select
                value={form.apiAccessRequired}
                onValueChange={(v) =>
                  update("apiAccessRequired", v as "" | "yes" | "no")}
              >
                <SelectTrigger className="mt-1 w-full">
                  <SelectValue placeholder={t("partnerApplication.selectOptional")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">{t("partnerApplication.yes")}</SelectItem>
                  <SelectItem value="no">{t("partnerApplication.no")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="countriesServed">{t("partnerApplication.countriesServed")}</Label>
              <Input
                id="countriesServed"
                value={form.countriesServed}
                onChange={(e) => update("countriesServed", e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="expectedMonthlyOrderVolume">
                {t("partnerApplication.expectedVolume")}
              </Label>
              <Input
                id="expectedMonthlyOrderVolume"
                value={form.expectedMonthlyOrderVolume}
                onChange={(e) =>
                  update("expectedMonthlyOrderVolume", e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
        </Card>

        <Card className="p-8 border-2 border-purple-100 bg-purple-50/30 space-y-4">
          <h2 className="text-xl font-semibold text-gray-900">
            {t("partnerApplication.sectionCompliance")}
          </h2>
          <label className="flex items-start gap-3 cursor-pointer">
            <Checkbox
              checked={form.complianceAccuracyConfirmed}
              onCheckedChange={(c) =>
                update("complianceAccuracyConfirmed", c === true)}
            />
            <span className="text-sm text-gray-700">
              {t("partnerApplication.complianceAccuracy")}
            </span>
          </label>
          {err("complianceAccuracyConfirmed")}
          <label className="flex items-start gap-3 cursor-pointer">
            <Checkbox
              checked={form.contactConsentConfirmed}
              onCheckedChange={(c) => update("contactConsentConfirmed", c === true)}
            />
            <span className="text-sm text-gray-700">
              {t("partnerApplication.contactConsent")}
            </span>
          </label>
          {err("contactConsentConfirmed")}
        </Card>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="w-full sm:w-auto bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-10 py-6 text-lg rounded-xl"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              {t("partnerApplication.submitting")}
            </>
          ) : (
            <>
              {t("partnerApplication.submit")}
              <ArrowRight className="ml-2 w-5 h-5" />
            </>
          )}
        </Button>
      </form>
    </div>
  );
}
