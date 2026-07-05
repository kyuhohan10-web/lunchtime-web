"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import {
  fetchRestaurantById,
  fetchRestaurantMenus,
  fetchUserSavedLists,
  saveRestaurantToList,
  priceLevelLabel,
  categoryLabel,
  type RestaurantDetail,
  type RestaurantMenuItem,
  type SavedList,
} from "@/lib/restaurants";

export default function RestaurantDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const restaurantId = params.id;

  const [userId, setUserId] = useState<string | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [menus, setMenus] = useState<RestaurantMenuItem[]>([]);
  const [savedLists, setSavedLists] = useState<SavedList[]>([]);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.replace("/login");
        return;
      }
      setUserId(session.user.id);
      fetchUserSavedLists(session.user.id).then(setSavedLists);
    });
  }, [router]);

  useEffect(() => {
    if (!restaurantId) return;
    Promise.all([
      fetchRestaurantById(restaurantId),
      fetchRestaurantMenus(restaurantId),
    ]).then(([detail, menuItems]) => {
      setRestaurant(detail);
      setMenus(menuItems);
      setLoading(false);
    });
  }, [restaurantId]);

  async function handleSave() {
    if (!userId || !restaurant) return;
    const defaultList = savedLists.find((list) => list.is_default) ?? savedLists[0];
    if (!defaultList) return;

    const result = await saveRestaurantToList(userId, defaultList.id, restaurant.id);
    if (result.success) setSaved(true);
  }

  if (loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="text-sm text-neutral-700">불러오는 중이에요...</p>
      </main>
    );
  }

  if (!restaurant) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-sm text-neutral-700">식당 정보를 찾을 수 없어요</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
        >
          홈으로
        </button>
      </main>
    );
  }

  const priceLabel = restaurant.average_price_text ?? priceLevelLabel(restaurant.price_level);
  const category = categoryLabel(restaurant.category_primary, restaurant.category_secondary);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-6">
      <button
        type="button"
        onClick={() => router.back()}
        className="w-fit text-sm text-neutral-700 underline"
      >
        ← 뒤로
      </button>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-xl font-bold text-neutral-900">{restaurant.name}</h1>
          {restaurant.is_open_now !== null && (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                restaurant.is_open_now
                  ? "bg-success/10 text-success"
                  : "bg-neutral-100 text-neutral-400"
              }`}
            >
              {restaurant.is_open_now ? "영업중" : "영업 정보 확인 필요"}
            </span>
          )}
        </div>

        {category && (
          <p className="mt-1 text-sm text-neutral-400">{category}</p>
        )}

        {restaurant.address_road && (
          <p className="mt-3 text-sm text-neutral-700">{restaurant.address_road}</p>
        )}

        {priceLabel && (
          <p className="mt-1 text-sm text-neutral-700">가격대: {priceLabel}</p>
        )}
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-neutral-700">대표 메뉴</h2>
        {menus.length === 0 ? (
          <p className="text-sm text-neutral-400">메뉴 정보 준비중이에요</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {menus.map((menu) => (
              <li key={menu.id} className="flex justify-between text-sm">
                <span className="text-neutral-900">{menu.menu_name}</span>
                {menu.price_text && (
                  <span className="text-neutral-400">{menu.price_text}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saved}
          className={`flex-1 rounded-xl border px-3 py-3 text-sm font-medium transition ${
            saved
              ? "border-accent bg-accent/10 text-accent"
              : "border-neutral-100 text-neutral-700"
          }`}
        >
          {saved ? "저장됨" : "저장"}
        </button>
        {restaurant.source_url && (
          <a
            href={restaurant.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 rounded-xl bg-primary px-3 py-3 text-center text-sm font-semibold text-white"
          >
            길찾기
          </a>
        )}
      </div>
    </main>
  );
}
