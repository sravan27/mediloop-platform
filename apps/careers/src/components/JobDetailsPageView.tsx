"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BookmarkPlus,
  Building2,
  CheckCircle2,
  DollarSign,
  Linkedin,
  Mail,
  MapPin,
  Share2,
  Twitter,
} from "lucide-react";
import { Badge, Button, Card } from "@mediloop/ui";
import type { JobListing } from "@/lib/jobs";
import { getJobApplyUrl } from "@/lib/jobs";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

function SectionDivider() {
  return <div className="border-t border-gray-200" role="separator" />;
}

export function JobDetailsPageView({ job }: { job: JobListing }) {
  const applyUrl = getJobApplyUrl(job);
  const jobsUrl = "/jobs";

  return (
    <div
      className="min-h-screen bg-gradient-to-b from-white via-gray-50 to-white"
      data-testid="careers-job-detail-page"
    >
      <div className="sticky top-0 z-10 border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 lg:px-8">
          <Button
            variant="ghost"
            asChild
            className="text-teal-600 hover:bg-teal-50 hover:text-teal-700"
          >
            <Link href={jobsUrl}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Careers
            </Link>
          </Button>
        </div>
      </div>

      <div className="border-b border-gray-200 bg-gradient-to-br from-teal-50 via-cyan-50 to-blue-50">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
          <Badge className="mb-4 bg-teal-100 text-teal-700 hover:bg-teal-100">
            {job.department}
          </Badge>
          <h1 className="mb-4 text-4xl text-gray-900 sm:text-5xl">{job.title}</h1>
          <p className="mb-6 text-xl text-gray-600">{job.description}</p>

          <div className="flex flex-wrap gap-4 text-gray-700">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-teal-600" />
              <span>{job.location}</span>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-teal-600" />
              <span>{job.type}</span>
            </div>
            <div className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-teal-600" />
              <span>{job.salary}</span>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-teal-600" />
              <span>{job.department}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Button
              asChild
              className="bg-teal-600 px-8 py-6 text-lg text-white hover:bg-teal-700"
            >
              <Link href={applyUrl} data-testid="careers-job-apply-link">
                Apply Now
              </Link>
            </Button>
            <Button
              variant="outline"
              className="border-teal-600 px-6 text-teal-600 hover:bg-teal-50"
            >
              <BookmarkPlus className="mr-2 h-4 w-4" />
              Save Job
            </Button>
            <Button variant="outline" className="border-gray-300 px-6 hover:bg-gray-50">
              <Share2 className="mr-2 h-4 w-4" />
              Share
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="space-y-8 lg:col-span-2">
            <section>
              <h2 className="mb-4 text-2xl text-gray-900">About the Role</h2>
              <div className="space-y-4">
                {job.aboutRole.length ? (
                  job.aboutRole.map((paragraph) => (
                    <p key={paragraph} className="leading-relaxed text-gray-700">
                      {paragraph}
                    </p>
                  ))
                ) : (
                  <p className="leading-relaxed text-gray-700">{job.description}</p>
                )}
              </div>
            </section>

            <SectionDivider />

            <section>
              <h2 className="mb-4 text-2xl text-gray-900">Key Responsibilities</h2>
              <ul className="space-y-3">
                {job.responsibilities.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" />
                    <span className="text-gray-700">{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <SectionDivider />

            <section>
              <h2 className="mb-4 text-2xl text-gray-900">Requirements</h2>
              <ul className="space-y-3">
                {job.requirements.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                    <span className="text-gray-700">{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <SectionDivider />

            <section>
              <h2 className="mb-4 text-2xl text-gray-900">Nice to Have</h2>
              <ul className="space-y-3">
                {job.niceToHave.length ? (
                  job.niceToHave.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <div className="mt-0.5 h-5 w-5 shrink-0">
                        <div className="ml-1.5 mt-1.5 h-2 w-2 rounded-full bg-gray-400" />
                      </div>
                      <span className="text-gray-600">{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-gray-700">No additional preferences listed.</li>
                )}
              </ul>
            </section>

            <SectionDivider />

            <section>
              <h2 className="mb-4 text-2xl text-gray-900">Benefits & Perks</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {job.benefits.map((benefit) => (
                  <div key={benefit} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-green-600" />
                    <span className="text-sm text-gray-700">{benefit}</span>
                  </div>
                ))}
              </div>
            </section>

            <SectionDivider />

            <section>
              <h2 className="mb-4 text-2xl text-gray-900">Our Hiring Process</h2>
              <div className="space-y-4">
                {job.hiringProcess.map((step, index) => (
                  <div key={step} className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700">
                      {index + 1}
                    </div>
                    <p className="flex-1 pt-1 text-gray-700">{step}</p>
                  </div>
                ))}
              </div>
            </section>

            <SectionDivider />

            <section>
              <h2 className="mb-4 text-2xl text-gray-900">About the Team</h2>
              <p className="leading-relaxed text-gray-700">{job.teamInfo}</p>
            </section>

            <Card className="rounded-3xl border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-8">
              <div className="text-center">
                <h3 className="mb-3 text-2xl text-gray-900">Ready to Make an Impact?</h3>
                <p className="mb-6 text-gray-600">
                  Join us in transforming healthcare delivery across Europe
                </p>
                <Button
                  asChild
                  className="bg-teal-600 px-8 py-6 text-lg text-white hover:bg-teal-700"
                >
                  <Link href={applyUrl}>Apply for this Position</Link>
                </Button>
                <p className="mt-4 text-sm text-gray-500">
                  We review applications on a rolling basis
                </p>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-1">
            <div className="sticky top-24 space-y-6">
              <Card className="rounded-3xl border-gray-200 p-6">
                <h3 className="mb-4 text-lg text-gray-900">Quick Apply</h3>
                <Button
                  asChild
                  className="mb-3 w-full bg-teal-600 text-white hover:bg-teal-700"
                >
                  <Link href={applyUrl}>Apply Now</Link>
                </Button>
                <Button variant="outline" className="w-full border-gray-300 hover:bg-gray-50">
                  <BookmarkPlus className="mr-2 h-4 w-4" />
                  Save for Later
                </Button>
              </Card>

              <Card className="rounded-3xl border-gray-200 p-6">
                <h3 className="mb-4 text-lg text-gray-900">Job Details</h3>
                <div className="space-y-4 text-sm">
                  <div>
                    <div className="mb-1 text-gray-500">Location</div>
                    <div className="text-gray-900">{job.location}</div>
                  </div>
                  <SectionDivider />
                  <div>
                    <div className="mb-1 text-gray-500">Job Type</div>
                    <div className="text-gray-900">{job.type}</div>
                  </div>
                  <SectionDivider />
                  <div>
                    <div className="mb-1 text-gray-500">Department</div>
                    <div className="text-gray-900">{job.department}</div>
                  </div>
                  <SectionDivider />
                  <div>
                    <div className="mb-1 text-gray-500">Salary Range</div>
                    <div className="text-gray-900">{job.salary}</div>
                  </div>
                </div>
              </Card>

              <Card className="rounded-3xl border-gray-200 p-6">
                <h3 className="mb-4 text-lg text-gray-900">Share this Job</h3>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1">
                    <Linkedin className="mr-2 h-4 w-4" />
                    LinkedIn
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1">
                    <Twitter className="mr-2 h-4 w-4" />
                    Twitter
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1">
                    <Mail className="mr-2 h-4 w-4" />
                    Email
                  </Button>
                </div>
              </Card>

              <Card className="rounded-3xl border-gray-200 p-6">
                <h3 className="mb-3 text-lg text-gray-900">Questions?</h3>
                <p className="mb-4 text-sm text-gray-600">
                  Have questions about this role? Our recruiting team is here to help.
                </p>
                <Button
                  variant="outline"
                  asChild
                  className="w-full border-teal-600 text-teal-600 hover:bg-teal-50"
                >
                  <Link href={`${getWebsiteHomeUrl().replace(/\/+$/, "")}/#/contact`}>
                    Contact Recruiting
                  </Link>
                </Button>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
