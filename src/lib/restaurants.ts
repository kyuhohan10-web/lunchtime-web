import { supabase } from "./supabaseClient";
import type { RecommendationRestaurant } from "./recommendations";

export type RestaurantDetail = {
  id: string;
  name: string;
  category_primary: string | null;
  category_secondary: string | null;
  address_road: string | null;
  price_level: string | null;
  average_price_text: string | null;
  business_status: string | null;
  is_open_now: boolean | null;
  image_url: string | null;
  source_url: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type RestaurantMenuItem = {
  id: string;
  menu_name: string;
  price_text: string | null;
  description: string | null;
};

export type SavedList = {
  id: string;
  name: string;
  list_type: string | null;
  is_default: boolean;
};

const RESTAURANT_COLUMNS =
  "id, name, category_primary, category_secondary, address_road, price_level, average_price_text, business_status, is_open_now, image_url, source_url, latitude, longitude";

export async function fetchRestaurantsByIds(
  ids: string[],
): Promise<Record<string, RestaurantDetail>> {
  if (ids.length === 0) return {};

  const { data, error } = await supabase
    .from("restaurants")
    .select(RESTAURANT_COLUMNS)
    .in("id", ids);

  if (error || !data) return {};

  return Object.fromEntries(data.map((row) => [row.id, row as RestaurantDetail]));
}

export async function fetchRestaurantById(id: string): Promise<RestaurantDetail | null> {
  const { data, error } = await supabase
    .from("restaurants")
    .select(RESTAURANT_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error || !data) return null;
  return data as RestaurantDetail;
}

export async function fetchRestaurantMenus(
  restaurantId: string,
): Promise<RestaurantMenuItem[]> {
  const { data, error } = await supabase
    .from("restaurant_menus")
    .select("id, menu_name, price_text, description")
    .eq("restaurant_id", restaurantId)
    .order("display_order", { ascending: true });

  if (error || !data) return [];
  return data as RestaurantMenuItem[];
}

export async function fetchUserSavedLists(userId: string): Promise<SavedList[]> {
  const { data, error } = await supabase
    .from("saved_lists")
    .select("id, name, list_type, is_default")
    .eq("user_id", userId);

  if (error || !data) return [];
  return data as SavedList[];
}

export async function saveRestaurantToList(
  userId: string,
  savedListId: string,
  restaurantId: string,
): Promise<{ success: boolean; alreadySaved: boolean }> {
  const { error } = await supabase.from("saved_places").insert({
    user_id: userId,
    saved_list_id: savedListId,
    restaurant_id: restaurantId,
  });

  if (error) {
    // unique(saved_list_id, restaurant_id) violation -> already saved
    if (error.code === "23505") {
      return { success: true, alreadySaved: true };
    }
    return { success: false, alreadySaved: false };
  }

  return { success: true, alreadySaved: false };
}

const PRICE_LEVEL_LABEL: Record<string, string> = {
  free: "무료",
  inexpensive: "1만원 이하",
  moderate: "1~2만원대",
  expensive: "2만원 이상",
  very_expensive: "고가",
};

export function priceLevelLabel(priceLevel: string | null): string | null {
  if (!priceLevel) return null;
  return PRICE_LEVEL_LABEL[priceLevel] ?? null;
}

// Maps Google Places "type" values (already fetched via Nearby Search,
// no extra API cost) to a broad Korean cuisine label for display.
const CATEGORY_LABEL_BY_TYPE: Record<string, string> = {
  korean_restaurant: "한식",
  japanese_restaurant: "일식",
  sushi_restaurant: "일식",
  ramen_restaurant: "일식",
  chinese_restaurant: "중식",
  italian_restaurant: "양식",
  french_restaurant: "양식",
  spanish_restaurant: "양식",
  american_restaurant: "양식",
  steak_house: "양식",
  hamburger_restaurant: "양식",
  mediterranean_restaurant: "양식",
  greek_restaurant: "양식",
  breakfast_restaurant: "양식",
  brunch_restaurant: "양식",
  thai_restaurant: "아시안",
  vietnamese_restaurant: "아시안",
  indian_restaurant: "아시안",
  indonesian_restaurant: "아시안",
  asian_restaurant: "아시안",
  cafe: "카페/디저트",
  coffee_shop: "카페/디저트",
  bakery: "카페/디저트",
  fast_food_restaurant: "패스트푸드",
  sandwich_shop: "패스트푸드",
  pizza_restaurant: "패스트푸드",
  meal_takeaway: "패스트푸드",
  meal_delivery: "패스트푸드",
  seafood_restaurant: "해산물",
  barbecue_restaurant: "고기/구이",
};

export function categoryLabel(
  categoryPrimary: string | null,
  categorySecondary: string | null,
): string | null {
  return (
    (categoryPrimary && CATEGORY_LABEL_BY_TYPE[categoryPrimary]) ||
    (categorySecondary && CATEGORY_LABEL_BY_TYPE[categorySecondary]) ||
    null
  );
}

const MATCHED_TAG_LABEL: Record<string, string> = {
  open_now: "영업중",
  price_match: "가격대 적합",
  category_match: "선호 카테고리",
  walkable: "도보 가능",
  context_fit: "상황에 딱 맞아요",
  highly_rated: "평점 좋음",
  preferred_category: "자주 찾는 스타일",
  saved_place: "저장한 곳",
};

export function matchedTagLabel(tag: string): string {
  return MATCHED_TAG_LABEL[tag] ?? tag;
}

// Which saved_lists.list_type a given recommendation context_type maps to,
// both for picking the default save-target list (pickDefaultSavedList) and
// for filtering "저장맛집" mode (fetchSavedNearby) down to the list that
// matches the currently selected situation.
const CONTEXT_TO_LIST_TYPE: Record<string, string> = {
  solo: "solo",
  team: "team",
  quick: "solo",
  mood_refresh: "mood",
  random: "solo",
};

/** Best-effort default saved_list for a given recommendation context_type. */
export function pickDefaultSavedList(
  lists: SavedList[],
  contextType: string,
): SavedList | null {
  const wantedType = CONTEXT_TO_LIST_TYPE[contextType] ?? "solo";
  return (
    lists.find((list) => list.list_type === wantedType) ??
    lists.find((list) => list.is_default) ??
    lists[0] ??
    null
  );
}

const WALK_METERS_PER_MINUTE = 70; // same pace assumption as the backend (_shared/scoring.ts)

/** Haversine distance in meters between two lat/lng points. */
function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const earthRadiusMeters = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * "저장맛집" mode (develop-plan-260705.md Stage 1 follow-up): instead of
 * calling create_recommendations, reads directly from the user's own
 * saved_places — no Google API call, no cost, always available offline of
 * network to Google. Filters down to saved lists matching the current
 * situation's list_type (falling back to ALL saved places if the user has
 * none in that specific list, so the mode is never a dead end), then
 * returns up to 3 nearest by straight-line distance. Returns fewer than 3
 * (or zero) when the user simply hasn't saved enough nearby — no
 * auto-fill from new recommendations, per product decision 2026-07-05.
 */
export async function fetchSavedNearby(
  userId: string,
  contextType: string,
  latitude: number,
  longitude: number,
): Promise<RecommendationRestaurant[]> {
  const { data: savedRows, error } = await supabase
    .from("saved_places")
    .select("restaurant_id, saved_list_id")
    .eq("user_id", userId);

  if (error || !savedRows || savedRows.length === 0) return [];

  const listIds = Array.from(new Set(savedRows.map((row) => row.saved_list_id)));
  const { data: listRows } = await supabase
    .from("saved_lists")
    .select("id, list_type")
    .in("id", listIds);

  const listTypeById = new Map((listRows ?? []).map((list) => [list.id, list.list_type]));
  const wantedType = CONTEXT_TO_LIST_TYPE[contextType] ?? "solo";

  let candidateRows = savedRows.filter((row) => listTypeById.get(row.saved_list_id) === wantedType);
  if (candidateRows.length === 0) candidateRows = savedRows;

  const restaurantIds = Array.from(new Set(candidateRows.map((row) => row.restaurant_id)));
  const restaurantMap = await fetchRestaurantsByIds(restaurantIds);

  return restaurantIds
    .map((id) => restaurantMap[id])
    .filter((r): r is RestaurantDetail => !!r && r.latitude !== null && r.longitude !== null)
    .map((r) => {
      const distance = haversineMeters(latitude, longitude, r.latitude!, r.longitude!);
      return {
        restaurant_id: r.id,
        rank_order: 0,
        name: r.name,
        recommendation_reason: "저장해둔 맛집이에요",
        walk_minutes_estimated: Math.max(1, Math.round(distance / WALK_METERS_PER_MINUTE)),
        distance_meters: Math.round(distance),
        average_price_text: r.average_price_text,
        is_open_now: r.is_open_now,
        matched_tags: ["saved_place"],
        total_score: 0,
      };
    })
    .sort((a, b) => a.distance_meters - b.distance_meters)
    .slice(0, 3)
    .map((item, index) => ({ ...item, rank_order: index + 1 }));
}
