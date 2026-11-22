import React from "react";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { getT } from "../../i18n/server";
import type { GrammarCard } from "../../modules/grammar/repository";
import type { CefrLevel } from "../../modules/profile/types";
import "./grammar.css";

/** Library list: CEFR tabs, then one card per published lesson with a ✓ once learned. */
export async function GrammarLibrary({
  cards,
  levels,
  level,
  total,
}: {
  cards: GrammarCard[];
  levels: CefrLevel[];
  level: CefrLevel | "ALL";
  total: number;
}) {
  const t = await getT();
  return (
    <div className="grammar-library">
      <header className="a5-hub-head">
        <h1>
          {t("Ngữ pháp")} <i>{t("để nói")}</i>
        </h1>
        {/* <p>{t("Bài ngắn: mẫu câu có ví dụ, lỗi hay gặp, tự kiểm tra và thử nói.")}</p> */}
      </header>

      {levels.length > 1 ? (
        <nav className="a5-mode-tabs" aria-label={t("Chọn trình độ")}>
          <Link
            href="/grammar?level=ALL"
            aria-current={level === "ALL" ? "page" : undefined}
          >
            {t("Tất cả")}
          </Link>
          {levels.map((value) => (
            <Link
              key={value}
              href={`/grammar?level=${value}`}
              aria-current={level === value ? "page" : undefined}
            >
              {value}
            </Link>
          ))}
        </nav>
      ) : null}

      {cards.length ? (
        <ul className="gl-cards">
          {cards.map((card) => (
            <li key={card.itemId}>
              <Link className="gl-card" href={`/grammar/${card.slug}`}>
                <span className="gl-card-head">
                  <strong>{card.title}</strong>
                  <span className="a5-badge">{card.cefrLevel}</span>
                </span>
                <span className="gl-card-summary">{card.summary}</span>
                {card.learned ? (
                  <span className="gl-card-done">
                    <CheckCircle2 aria-hidden size={16} />
                    {t("Đã học")}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-state">
          {total
            ? t("Chưa có bài ở trình độ này.")
            : t("Chưa có bài ngữ pháp. Hãy quay lại sau.")}
        </p>
      )}
    </div>
  );
}
