import Link from "next/link";
import { JOB_LISTINGS } from "@/lib/jobs";

export function JobsList() {
  return (
    <div className="space-y-4" data-testid="careers-jobs-list">
      {JOB_LISTINGS.map((job) => (
        <article
          key={job.slug}
          className="rounded-xl border border-gray-200 bg-white p-6"
        >
          <h2 className="text-lg font-semibold text-gray-900">
            <Link href={`/jobs/${job.slug}`} className="hover:text-ml-teal-700">
              {job.title}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {job.department} · {job.location}
          </p>
          <p className="mt-3 text-sm text-gray-600">{job.summary}</p>
        </article>
      ))}
    </div>
  );
}
