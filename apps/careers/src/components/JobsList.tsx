import Link from "next/link";
import { getActiveJobs, jobSlug } from "@/lib/jobs";

export function JobsList() {
  const jobs = getActiveJobs();

  return (
    <div className="space-y-4" data-testid="careers-jobs-list">
      {jobs.map((job) => (
        <article
          key={job.id}
          className="rounded-xl border border-gray-200 bg-white p-6"
        >
          <h2 className="text-lg font-semibold text-gray-900">
            <Link href={`/jobs/${jobSlug(job)}`} className="hover:text-ml-teal-700">
              {job.title}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {job.department} · {job.location} · {job.type}
          </p>
          <p className="mt-3 text-sm text-gray-600">{job.description}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {job.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700"
              >
                {tag}
              </span>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}
