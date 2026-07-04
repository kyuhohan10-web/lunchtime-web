"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import {
  requestRecommendations,
  type RecommendationRestaurant,
  type RecommendationRequestPayload,
} from "@/lib/recommendations";

const SITUATIONS: {
  label: string;
  contextType: RecommendationRequestPayload["context_type"];
  isRandom: boolean;
}[] = [
  { label: "혼밥", contextType: "solo", isRandom: false },
  { label: "팀점심", contextType: "team", isRandom: false },
  { label: "빠른 식사", contextType: "quick", isRandom: false },
  { label: "기분전환", contextType: "mood_refresh", isRandom: false },
  { label: "랜덤 추천", contextType: "random", isRandom: true },
];

type ViewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "empty" }
  | { status: "error"; message: string }
  | { status: "success"; restaurants: RecommendationRestaurant[] };

export default function HomePage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [situationIndex, setSituationIndex] = useState(0);
  const [view, setView] = useState<ViewState>({ status: "idle" });

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.replace("/login");
        return;
      }
      setUserId(session.user.id);
      setCheckingSession(false);
    });
  }, [router]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  function getCurrentPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (!("geolocation" in navigator)) {
        reject(new Error("이 브라우저는 위치 정보를 지원하지 않아요"));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 10000,
      });
    });
  }

  async function handleRecommend() {
    if (!userId) return;
    setView({ status: "loading" });

    let position: GeolocationPosition;
    try {
      position = await getCurrentPosition();
    } catch {
      setView({
        status: "error",
        message: "위치 정보를 가져오지 못했어요. 위치 권한을 확인해주세요",
      });
      return;
    }

    const situation = SITUATIONS[situationIndex];

    const response = await requestRecommendations({
      user_id: userId,
      context_type: situation.contextType,
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      walk_minutes_max: 15,
      is_random_mode: situation.isRandom,
    });

    if (!response.success) {
      setView({ status: "error", message: response.error.message });
      return;
    }

    if (response.data.result_count === 0) {
      setView({ status: "empty" });
      return;
    }

    setView({ status: "success", restaurants: response.data.restaurants });
  }

  if (checkingSession) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="text-sm text-neutral-700">확인 중이에요...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-neutral-900">Lunchtime</h1>
        <button
          type="button"
          onClick={handleLogout}
          className="text-sm text-neutral-700 underline"
        >
          로그아웃
        </button>
      </header>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-neutral-700">
          지금 상황을 골라주세요
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {SITUATIONS.map((situation, index) => (
            <button
              key={situation.label}
              type="button"
              onClick={() => setSituationIndex(index)}
              className={`rounded-2xl border px-3 py-4 text-sm font-medium transition ${
                situationIndex === index
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-neutral-100 bg-white text-neutral-700"
              }`}
            >
              {situation.label}
            </button>
          ))}
        </div>
      </section>

      <button
        type="button"
        onClick={handleRecommend}
        disabled={view.status === "loading"}
        className="rounded-2xl bg-primary px-4 py-4 text-base font-semibold text-white transition disabled:opacity-50"
      >
        {view.status === "loading" ? "찾고 있어요..." : "지금 추천받기"}
      </button>

      {view.status === "error" && (
        <div className="rounded-2xl bg-error/10 px-4 py-4 text-sm text-error">
          {view.message}
        </div>
      )}

      {view.status === "empty" && (
        <div className="rounded-2xl bg-neutral-100 px-4 py-6 text-center text-sm text-neutral-700">
          조건에 맞는 점심 후보가 없어요. 거리 조건을 넓혀볼까요?
        </div>
      )}

      {view.status === "success" && (
        <section className="flex flex-col gap-3">
          {view.restaurants.map((restaurant) => (
            <article
              key={restaurant.restaurant_id}
              className="rounded-2xl bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-neutral-900">
                  {restaurant.name}
                </h3>
                {restaurant.is_open_now !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      restaurant.is_open_now
                        ? "bg-success/10 text-success"
                        : "bg-neutral-100 text-neutral-400"
                    }`}
                  >
                    {restaurant.is_open_now ? "영업중" : "영업 정보 확인 필요"}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-neutral-700">
                {restaurant.recommendation_reason}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {restaurant.matched_tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-secondary px-2 py-0.5 text-xs text-neutral-700"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs text-neutral-400">
                도보 {restaurant.walk_minutes_estimated}분 ·{" "}
                {restaurant.distance_meters}m
              </p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
