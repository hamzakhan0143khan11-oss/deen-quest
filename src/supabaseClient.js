import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://wptbbnibqfnjddlmowaq.supabase.co";

const supabaseKey = "sb_publishable_tdvjp-N8OH7vt8HDOm00Jw_tQXsrXcF";

export const supabase = createClient(
  supabaseUrl,
  supabaseKey
);