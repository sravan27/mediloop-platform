import Link from "next/link";
import type { JobListing } from "@/lib/jobs";
import { getJobApplyUrl } from "@/lib/jobs";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

type JobDetailSectionsProps = {
  job: JobListing;
};

function SectionList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

export function JobDetailSections({ job }: JobDetailSectionsProps) {
  const applyUrl = getJobApplyUrl(job, getWebsiteHomeUrl());

  return (
    <article data-testid="careers-job-detail-content">
      <p className="text-gray-700">{job.description}</p>

      <div className="mt-8 space-y-8">
        <SectionList title="About the role" items={job.aboutRole} />
        <SectionList title="Responsibilities" items={job.responsibilities} />
        <SectionList title="Requirements" items={job.requirements} />
        <SectionList title="Nice to have" items={job.niceToHave} />
        <SectionList title="Benefits" items={job.benefits} />
        <SectionList title="Hiring process" items={job.hiringProcess} />
      </div>

      {job.teamInfo ? (
        <section className="mt-8 rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-700">
          <h2 className="text-lg font-semibold text-gray-900">About the team</h2>
          <p className="mt-2">{job.teamInfo}</p>
        </section>
      ) : null}

      {job.salary ? (
        <p className="mt-6 text-sm text-gray-600">
          <span className="font-medium text-gray-900">Salary:</span> {job.salary}
        </p>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-3">
        <a
          href={applyUrl}
          className="inline-flex rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white"
          data-testid="careers-job-apply-link"
        >
          Apply on mediloop.com
        </a>
        <Link
          href="/login?returnTo=/candidate/applications"
          className="inline-flex rounded-lg border border-ml-teal-600 px-4 py-2 text-sm font-medium text-ml-teal-700"
        >
          Candidate login
        </Link>
      </div>

      <p className="mt-6 text-xs text-gray-500">
        Application workflow intentionally remains on the marketing website (
        <code>/jobs/:id/apply</code>) until Neon HR integration. Job listings and detail pages are
        canonical on careers.mediloop.com.
      </p>
    </article>
  );
}
