import { supabase } from "./supabaseClient";

export type RecommendationRestaurant = {
  restaurant_id: string;
  rank_order: number;
  name: string;
  recommendation_reason: string;
  walk_minutes_estimated: number;
  distance_meters: number;
  average_price_text: string | null;
  is_open_now: boolean | null;
  matched_tags: string[];
  total_score: number;
};

export type RecommendationSuccess = {
  success: true;
  data: {
    recommendation_session_id: string;
    result_count: number;
    restaurants: RecommendationRestaurant[];
    used_cache: boolean;
    latency_ms: number;
  };
  error: null;
};

export type RecommendationFailure = {
  success: false;
  data: null;
  error: {
    code: string;
    message: string;
  };
};

export type RecommendationResponse = RecommendationSuccess | RecommendationFailure;

export type RecommendationRequestPayload = {
  user_id: string;
  context_type: "solo" | "team" | "quick" | "hearty" | "mood_refresh" | "random";
  latitude: number;
  longitude: number;
  walk_minutes_max?: number;
  price_range_filter?: string;
  category_filters?: string[];
  mood_filter?: string;
  people_count?: number;
  is_random_mode?: boolean;
};

const FUNCTION_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/create_recommendations`;

export async function requestRecommendations(
  payload: RecommendationRequestPayload,
): Promise<RecommendationResponse> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return {
      success: false,
      data: null,
      error: { code: "UNAUTHORIZED", message: "No active session" },
    };
  }

  const res = await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(payload),
  });

  const json = await res.json();

  // Gateway-level auth rejections (e.g. invalid JWT) return a bare
  // {code, message} shape with no `success` wrapper — normalize both
  // shapes to RecommendationResponse (see docs/api_response_examples_template.md §3-1).
  if (typeof json.success !== "boolean") {
    return {
      success: false,
      data: null,
      error: {
        code: String(json.code ?? "UNKNOWN_ERROR"),
        message: String(json.message ?? "Request failed"),
      },
    };
  }

  return json as RecommendationResponse;
}
