"use client";

import { useEffect, useRef } from "react";
import { incrementProjectViews } from "@/lib/actions/projects";

/**
 * Counts one view per visit.  Kept in a client component so the counter is a
 * side effect of the visit rather than of rendering the page on the server.
 */
export function ProjectViewTracker({ projectId }: { projectId: string }) {
  const counted = useRef(false);

  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    void incrementProjectViews(projectId);
  }, [projectId]);

  return null;
}
