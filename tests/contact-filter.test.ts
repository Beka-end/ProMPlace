import { describe, expect, it } from "vitest";
import {
  inspectMessage,
  isMessageAllowed,
  guardMessage,
  type ViolationReason,
} from "@/lib/guard/contact-filter";

/**
 * The guard has two failure modes and both are equally bad:
 * letting contact details through, and blocking ordinary project talk.
 */

const ALLOWED = [
  "Привет! Расскажите подробнее про интеграцию с вашим API.",
  "Нужен Python 3.12 и React 19, остальное на ваше усмотрение.",
  "Срок 10 дней, бюджет $500 за первый этап.",
  "Бюджет 1 000 000 тенге — это в рамках рынка?",
  "Могу сделать за 15 000 ₸ за 20 дней.",
  "PostgreSQL 16.13 с pgvector 0.8.1, релиз 2026-08-27.",
  "Стек: Next.js 16, TypeScript 5.9, Tailwind CSS 4.3.",
  "Я использую @types/node и @supabase/ssr в проекте.",
  "В CSS нужен @media (min-width: 768px) для планшетов.",
  "Задача #12345 в трекере, оценка 40 часов.",
  "Версия API v2, лимит 100 запросов в секунду.",
  "Готов начать в понедельник, работаю по 6 часов в день.",
  "Оплата по milestone внутри платформы, как обычно.",
  "Мой рейт 45 долларов в час, но за этот объём сделаю за 40.",
  "Сделаю дизайн-систему на 24 компонента за 3 недели.",
  // Messenger names as part of the actual work — must stay allowed.
  "Нужен Telegram bot для склада, приём фото и отчётов.",
  "I can build the WhatsApp Business API integration for you.",
  "Опыт: телеграм-боты на aiogram, парсер Instagram, вебхуки.",
  "Клиент хочет рассылку уведомлений в WhatsApp через официальный API.",
];

const BLOCKED: Array<[string, ViolationReason]> = [
  ["Мой email: developer@gmail.com, пишите туда", "email"],
  ["write me at john.doe+work@example.co.uk", "email"],
  ["пиши мне на john (at) example dot com", "email"],
  ["Мой телеграм @devmaster, там быстрее", "messenger"],
  ["Давай в whatsapp обсудим детали", "messenger"],
  ["Пишите в вотсап, я там чаще", "messenger"],
  ["t.me/devmaster — мой канал", "messenger"],
  ["My skype is live:john.doe", "messenger"],
  ["тг: @fastdev", "messenger"],
  ["Мой номер +7 707 123 45 67, звоните", "phone"],
  ["87071234567 — звони в любое время", "phone"],
  ["Call me at +1 (415) 555-0132", "phone"],
  ["Kaspi Gold 4400 4302 1234 5678", "banking"],
  ["Переведи на каспи, я скину реквизиты", "banking"],
  ["IBAN KZ12 3456 7890 1234 56", "banking"],
  ["Оплати через paypal.me/johndoe", "payment_link"],
  ["Принимаю USDT TRC20, так быстрее", "payment_link"],
  ["Давай напрямую, без комиссии платформы", "bypass_intent"],
  ["Можем работать мимо платформы, дам скидку 20%", "bypass_intent"],
  ["let's take this off platform and avoid the fee", "bypass_intent"],
  ["you can pay me directly, it's cheaper", "bypass_intent"],
  ["Дай свой номер телефона, договоримся", "bypass_intent"],
  ["Переведи на карту, я начну сегодня", "bypass_intent"],
];

describe("contact guard — ordinary project talk is delivered", () => {
  for (const message of ALLOWED) {
    it(`allows: ${message.slice(0, 56)}`, () => {
      const result = inspectMessage(message);
      expect(
        result.blocked,
        `unexpectedly blocked because of: ${result.reasons.join(", ")}`,
      ).toBe(false);
    });
  }
});

describe("contact guard — contact and payment details are blocked", () => {
  for (const [message, reason] of BLOCKED) {
    it(`blocks (${reason}): ${message.slice(0, 48)}`, () => {
      const result = inspectMessage(message);
      expect(result.blocked).toBe(true);
      expect(result.reasons).toContain(reason);
      expect(result.matches.length).toBeGreaterThan(0);
    });
  }
});

describe("contact guard — obfuscation", () => {
  const obfuscated = [
    "мой t-e-l-e-g-r-a-m: devmaster",
    "пиши в tелеграм (первая буква латинская)",
    "w h a t s a p p лучше",
    "мой емейл: dev​master@mail.ru",
    "+7 (707) 123-45-67",
    "8 707 123 45 67",
  ];
  for (const message of obfuscated) {
    it(`sees through: ${message.slice(0, 48)}`, () => {
      expect(isMessageAllowed(message)).toBe(false);
    });
  }
});

describe("contact guard — API details", () => {
  it("returns no reasons for an empty message", () => {
    expect(inspectMessage("")).toEqual({ blocked: false, reasons: [], matches: [] });
    expect(inspectMessage("   ").blocked).toBe(false);
  });

  it("deduplicates reasons", () => {
    const result = inspectMessage("пиши на a@b.com или c@d.com");
    expect(result.reasons.filter((r) => r === "email")).toHaveLength(1);
  });

  it("reports several categories at once", () => {
    const result = inspectMessage("Мой telegram @dev, номер +7 707 123 45 67, оплата напрямую");
    expect(new Set(result.reasons).size).toBeGreaterThanOrEqual(2);
  });

  it("keeps an excerpt of what triggered the rule", () => {
    const result = inspectMessage("напиши на dev@example.com");
    expect(result.matches[0]?.excerpt).toContain("dev@example.com");
  });

  it("explains the rejection in both languages", () => {
    expect(guardMessage(["phone"], "en")).toMatch(/phone number/);
    expect(guardMessage(["phone"], "ru")).toMatch(/номер телефона/);
  });

  it("is safe on very long input", () => {
    const long = "нормальный текст ".repeat(500);
    expect(isMessageAllowed(long)).toBe(true);
  });
});
