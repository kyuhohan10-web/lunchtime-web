import { supabase } from "./supabaseClient";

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
  "id, name, category_primary, category_secondary, address_road, price_level, average_price_text, business_status, is_open_now, image_url, source_url";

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
};

export function matchedTagLabel(tag: string): string {
  return MATCHED_TAG_LABEL[tag] ?? tag;
}

/** Best-effort default saved_list for a given recommendation context_type. */
export function pickDefaultSavedList(
  lists: SavedList[],
  contextType: string,
): SavedList | null {
  const listTypeByContext: Record<string, string> = {
    solo: "solo",
    team: "team",
    quick: "solo",
    mood_refresh: "mood",
    random: "solo",
  };
  const wantedType = listTypeByContext[contextType] ?? "solo";
  return (
    lists.find((list) => list.list_type === wantedType) ??
    lists.find((list) => list.is_default) ??
    lists[0] ??
    null
  );
}
