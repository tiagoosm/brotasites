"use client";

import { useEffect, useState } from "react";
import { loadTeam } from "@/lib/sites";
import { getBrowserSupabase } from "@/lib/supabase/client";

/**
 * E67: whether the person is on the team, for the words on the page. Until it is known, the page is
 * the one everyone sees. The server and the database decide on their own.
 */
export function useTeam(): boolean {
  const [team, setTeam] = useState(false);
  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (supabase) void loadTeam(supabase).then(setTeam, () => undefined);
  }, []);
  return team;
}
