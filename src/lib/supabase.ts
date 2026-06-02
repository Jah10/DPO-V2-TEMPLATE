import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

// Read from Vite env — these are SAFE to expose (public keys)
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in your .env.local file"
  );
}

/**
 * Singleton Supabase client.
 * The `anon` key is safe to expose — Supabase RLS policies protect your data.
 * Your DPO CompanyToken is a DIFFERENT secret and lives in the Edge Function.
 */
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);
