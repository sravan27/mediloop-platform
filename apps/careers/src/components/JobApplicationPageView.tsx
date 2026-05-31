"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { Button } from "@mediloop/ui";
import { JobApplicationForm } from "@/components/JobApplicationForm";
import type { JobListing } from "@/lib/jobs";
import { jobSlug } from "@/lib/jobs";

type JobApplicationPageViewProps = {
  job: JobListing;
};

export function JobApplicationPageView({ job }: JobApplicationPageViewProps) {
  const router = useRouter();
  const jobDetailsHref = `/jobs/${jobSlug(job)}`;

  const handleClose = useCallback(() => {
    router.push(jobDetailsHref);
  }, [router, jobDetailsHref]);

  if (!job.id || job.id === "0" || job.id.trim() === "") {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-teal-50/30 to-cyan-50/30">
      <div className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Button variant="ghost" asChild className="mb-4 rounded-xl hover:bg-gray-100">
            <Link href={jobDetailsHref}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Job Details
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl text-gray-900">Apply for {job.title}</h1>
            <p className="mt-2 text-gray-600">
              Join the Mediloop team and help transform healthcare delivery
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-white shadow-lg">
          <div className="grid lg:grid-cols-[400px_1fr]">
            <div className="hidden border-r border-gray-100 bg-gradient-to-br from-teal-50/30 to-cyan-50/30 lg:flex lg:flex-col">
              <div className="overflow-hidden">
                <Image
                  src="/images/recruiter-apply.png"
                  alt="Join our team at Mediloop"
                  width={400}
                  height={300}
                  className="h-auto w-full object-cover"
                  priority
                />
              </div>
              <div className="flex-1 p-6">
                <h3 className="mb-3 text-lg text-gray-900">Why Join Mediloop?</h3>
                <div className="space-y-2.5">
                  {[
                    "Make a real impact on healthcare delivery across Europe",
                    "Work with cutting-edge technology and innovative solutions",
                    "Collaborative, inclusive, and mission-driven culture",
                    "Competitive compensation and comprehensive benefits",
                    "Professional growth and development opportunities",
                  ].map((benefit) => (
                    <div key={benefit} className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-cyan-500">
                        <CheckCircle className="h-2.5 w-2.5 text-white" />
                      </div>
                      <p className="text-sm leading-snug text-gray-600">{benefit}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-8 lg:p-12">
              <JobApplicationForm
                jobId={job.id}
                jobTitle={job.title}
                onClose={handleClose}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
