import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export interface PlatformStats {
  developers: number;
  clients: number;
  projects_open: number;
  projects_completed: number;
  total_budget: number;
}

export interface FeaturedProject {
  id: string;
  title: string;
  description: string;
  budget_min: number;
  budget_max: number;
  currency: string;
  skills: string[];
  created_at: string;
  category_name: string | null;
  proposals_count: number;
}

export interface FeaturedDeveloper {
  id: string;
  full_name: string;
  headline: string | null;
  avatar_url: string | null;
  skills: string[];
  hourly_rate: number | null;
  rating: number;
  reviews_count: number;
  completed_projects: number;
  country: string | null;
}

const EMPTY_STATS: PlatformStats = {
  developers: 0,
  clients: 0,
  projects_open: 0,
  projects_completed: 0,
  total_budget: 0,
};

/**
 * The landing page must render for anonymous visitors, so it reads through
 * SECURITY DEFINER functions that expose only public columns.
 */
export async function getLandingData() {
  if (!isSupabaseConfigured) {
    return { stats: EMPTY_STATS, projects: [] as FeaturedProject[], developers: [] as FeaturedDeveloper[] };
  }

  try {
    const supabase = await createClient();
    const [statsResult, projectsResult, developersResult] = await Promise.all([
      supabase.rpc("platform_stats"),
      supabase.rpc("featured_projects", { p_limit: 6 }),
      supabase.rpc("featured_developers", { p_limit: 4 }),
    ]);

    return {
      stats: (statsResult.data as unknown as PlatformStats | null) ?? EMPTY_STATS,
      projects: (projectsResult.data as unknown as FeaturedProject[] | null) ?? [],
      developers: (developersResult.data as unknown as FeaturedDeveloper[] | null) ?? [],
    };
  } catch {
    return { stats: EMPTY_STATS, projects: [] as FeaturedProject[], developers: [] as FeaturedDeveloper[] };
  }
}
