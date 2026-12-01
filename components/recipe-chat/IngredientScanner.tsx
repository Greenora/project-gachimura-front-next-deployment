"use client";

import { useState, useRef } from "react";
import Image from "next/image";
import { Language } from "@/app/common/types";
import { API_CONFIG } from "@/config/api";

interface IngredientScannerProps {
  lang: Language;
  selectedImage: string | null;
  setSelectedImage: (img: string | null) => void;
  isAnalyzing: boolean;
  setIsAnalyzing: (analyzing: boolean) => void;
  ingredients: string[];
  setIngredients: React.Dispatch<React.SetStateAction<string[]>>;
  onAnalyzeComplete: (detected: string[]) => void;
  onRecommendRequest?: () => void;
}

export default function IngredientScanner({
  lang,
  selectedImage,
  setSelectedImage,
  isAnalyzing,
  setIsAnalyzing,
  ingredients,
  setIngredients,
  onAnalyzeComplete,
  onRecommendRequest,
}: IngredientScannerProps) {
  const [tagInput, setTagInput] = useState("");
  const [scanError, setScanError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 캔버스를 이용한 클라이언트 사이드 이미지 최적화 (업로드 속도 대폭 개선)
  const compressImage = (dataUrl: string, maxDimension = 1280, quality = 0.8): Promise<string> => {
    return new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        let { width, height } = img;
        if (width <= 0 || height <= 0) {
          resolve(dataUrl);
          return;
        }
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL("image/jpeg", quality);
          resolve(compressed && compressed !== "data:," ? compressed : dataUrl);
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isAnalyzing) return;
    const file = e.target.files?.[0];
    if (file) {
      setScanError(null);
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  };

  const handleAnalyzeImage = async () => {
    if (!selectedImage || isAnalyzing) return;
    setIsAnalyzing(true);
    setScanError(null);

    try {
      // 이미지 최적화 압축 후 백엔드 전송
      const optimizedImage = await compressImage(selectedImage);

      const res = await fetch(`${API_CONFIG.PUBLIC_BASE_URL}/recipe-chat/scan-ingredients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: optimizedImage,
          lang: lang === Language.japanese ? "japanese" : "korean",
        }),
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        throw new Error(`Server error: ${res.status} ${errorText}`);
      }

      const data = await res.json();
      const detected: string[] = Array.isArray(data.ingredients) ? data.ingredients : [];

      if (detected.length === 0) {
        setScanError(
          lang === Language.japanese
            ? "写真から食材を検出できませんでした。別の写真を試すか、下の入力欄から手動で追加してください。"
            : "사진에서 식재료를 감지하지 못했습니다. 다른 사진을 시도하시거나 아래 보관함에서 직접 재료를 추가해 주세요."
        );
        setIsAnalyzing(false);
        return;
      }

      onAnalyzeComplete(detected);
    } catch (error: unknown) {
      console.error("AI Ingredient Scan Error:", error);
      setScanError(
        lang === Language.japanese
          ? "写真の分析中にエラーが発生しました。もう一度お試しください。"
          : "사진 분석 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTag = tagInput.trim();
    if (cleanTag && !ingredients.includes(cleanTag)) {
      setIngredients((prev) => [...prev, cleanTag]);
      setTagInput("");
    }
  };

  const handleRemoveTag = (tag: string) => {
    setIngredients((prev) => prev.filter((t) => t !== tag));
  };

  return (
    <div className="w-full md:w-[350px] lg:w-[400px] flex flex-col gap-6 md:shrink-0">
      {/* 이미지 업로드 카드 */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm flex flex-col gap-4">
        <h2 className="text-md font-black text-gray-900 flex items-center gap-2">
          📸 <span>{lang === Language.japanese ? "冷蔵庫の写真分析" : "냉장고 사진 분석"}</span>
        </h2>

        <p className="text-xs text-gray-500 font-bold leading-relaxed">
          {lang === Language.japanese
            ? "冷蔵庫の食材を撮影してアップロードすると、AI가 자동으로 식재료를 인식합니다."
            : "냉장고나 식재료 사진을 올려주시면 AI가 어떤 식재료가 남아있는지 자동으로 찾아냅니다."}
        </p>

        <div
          onClick={() => {
            if (!isAnalyzing) fileInputRef.current?.click();
          }}
          aria-disabled={isAnalyzing}
          className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center gap-3 transition-all group relative overflow-hidden min-h-[180px] ${
            isAnalyzing
              ? "border-green-500/60 cursor-not-allowed"
              : "border-gray-200 cursor-pointer hover:border-green-600 hover:bg-green-50/20"
          }`}
        >
          {selectedImage ? (
            <>
              <Image
                src={selectedImage}
                alt="selected"
                fill
                className="object-cover"
              />
              {!isAnalyzing && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-xs font-bold text-white bg-green-700/90 px-3 py-1.5 rounded-full">
                    {lang === Language.japanese ? "写真変更" : "사진 변경하기"}
                  </span>
                </div>
              )}
              {isAnalyzing && (
                <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5 z-10 text-white px-4 text-center">
                  <div className="w-8 h-8 border-[3px] border-white/30 border-t-white rounded-full animate-spin" />
                  <span className="text-xs font-bold tracking-tight">
                    {lang === Language.japanese ? "AIが食材を分析中..." : "AI가 식재료를 분석 중..."}
                  </span>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 group-hover:bg-green-50 group-hover:text-green-600 transition-colors">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                  <circle cx="12" cy="13" r="4"></circle>
                </svg>
              </div>
              <span className="text-xs font-black text-gray-600 group-hover:text-green-700 transition-colors">
                {lang === Language.japanese ? "写真を選択またはドラッグ" : "사진 올리기 / 촬영하기"}
              </span>
              <span className="text-[10px] text-gray-400 font-bold">
                PNG, JPG (최대 10MB)
              </span>
            </>
          )}
        </div>

        <input
          type="file"
          accept="image/*"
          ref={fileInputRef}
          onChange={handleImageChange}
          disabled={isAnalyzing}
          className="hidden"
        />

        {selectedImage && !isAnalyzing && (
          <button
            onClick={handleAnalyzeImage}
            className="w-full py-3 rounded-xl bg-green-700 hover:bg-green-800 text-sm font-bold text-white transition-colors flex justify-center items-center gap-2 shadow-md animate-in fade-in slide-in-from-bottom-2 duration-200"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
            </svg>
            <span>{lang === Language.japanese ? "AIで食材を分析" : "AI 재료 스캔 시작"}</span>
          </button>
        )}

        {selectedImage && isAnalyzing && (
          <div className="w-full py-3 px-4 rounded-xl bg-gray-100 border border-gray-200 text-xs font-semibold text-gray-500 flex items-center justify-center gap-2 select-none">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>
              {lang === Language.japanese
                ? "分析中は新しい写真をアップロードできません"
                : "분석이 끝날 때까지 사진 변경이 제한됩니다"}
            </span>
          </div>
        )}

        {scanError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 font-medium leading-relaxed">
            {scanError}
          </div>
        )}
      </div>

      {/* 식재료 보관함 (태그 수동 추가) */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm flex flex-col gap-4">
        <h2 className="text-md font-black text-gray-900 flex items-center gap-2">
          🥕 <span>{lang === Language.japanese ? "保有食材リスト" : "보유 식재료 관리"}</span>
        </h2>

        <p className="text-xs text-gray-500 font-bold leading-relaxed">
          {lang === Language.japanese
            ? "分析された食材に加え, 직접 키워드를 입력해 식재료를 추가할 수 있습니다."
            : "사진에서 인식된 재료 외에, 가지고 계신 재료를 직접 입력해 보관함에 넣을 수 있습니다."}
        </p>

        {/* 태그 입력 폼 */}
        <form onSubmit={handleAddTag} className="flex gap-2">
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            placeholder={lang === Language.japanese ? "例: 牛肉, たまねぎ" : "예: 양파, 우유, 버터"}
            className="flex-1 px-3 py-2 rounded-lg border border-gray-200 outline-none focus:border-green-600 text-xs text-black"
          />
          <button
            type="submit"
            className="px-3 rounded-lg bg-gray-950 hover:bg-gray-800 text-white text-xs font-bold transition-colors"
          >
            {lang === Language.japanese ? "追加" : "추가"}
          </button>
        </form>

        {/* 식재료 태그 리스트 */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5 min-h-[60px] p-3 rounded-xl bg-gray-50 border border-gray-100">
            {ingredients.length > 0 ? (
              ingredients.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-700 shadow-sm transition-all hover:border-red-300 hover:text-red-600 cursor-pointer"
                  onClick={() => handleRemoveTag(tag)}
                  title={lang === Language.japanese ? "クリックで削除" : "클릭하면 제거됩니다"}
                >
                  <span>{tag}</span>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </span>
              ))
            ) : (
              <span className="text-[11px] text-gray-400 font-bold m-auto">
                {lang === Language.japanese ? "登録された食材がありません" : "식재료를 추가해 주세요"}
              </span>
            )}
          </div>

          {ingredients.length > 0 && onRecommendRequest && (
            <button
              onClick={onRecommendRequest}
              type="button"
              className="w-full py-2.5 rounded-xl bg-green-700 hover:bg-green-800 text-xs font-bold text-white transition-all flex justify-center items-center gap-1.5 shadow-md animate-in fade-in duration-200"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
              </svg>
              <span>{lang === Language.japanese ? "この食材でレシピを推薦" : "이 재료들로 요리 추천받기"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
