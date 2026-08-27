/**
 * DevMarket contact & payment guard.
 *
 * The platform earns a commission on every deal, so the chat must not become a
 * channel for moving that deal off-platform.  This module inspects a message
 * BEFORE it is stored: when it matches, the message is never written to the
 * database and a violation is recorded instead.
 *
 * Two failure modes matter equally:
 *
 *   1. Contact details must not get through — including obfuscated ones
 *      ("t e l e g r a m", "john (at) mail dot com", Cyrillic look-alikes).
 *   2. Ordinary project talk must NOT be blocked — "Python 3.12", "10 дней",
 *      "$500", "бюджет 1 000 000 тенге", "нужен Telegram bot".
 *
 * The database enforces the same policy independently
 * (public.detect_contact_info in supabase/migrations/0003_functions.sql), so a
 * code path that forgets to call this module still cannot store contact data.
 */

export type ViolationReason =
  | "email"
  | "phone"
  | "messenger"
  | "banking"
  | "payment_link"
  | "bypass_intent";

export interface GuardMatch {
  reason: ViolationReason;
  /** Human readable explanation shown to the sender. */
  label: string;
  /** The fragment that triggered the rule, kept for the moderation log. */
  excerpt: string;
}

export interface GuardResult {
  blocked: boolean;
  reasons: ViolationReason[];
  matches: GuardMatch[];
}

export const REASON_LABELS: Record<ViolationReason, string> = {
  email: "an e-mail address",
  phone: "a phone number",
  messenger: "a messenger contact (Telegram, WhatsApp, …)",
  banking: "bank or card details",
  payment_link: "an external payment link",
  bypass_intent: "an offer to move the deal off the platform",
};

export const REASON_LABELS_RU: Record<ViolationReason, string> = {
  email: "адрес электронной почты",
  phone: "номер телефона",
  messenger: "контакт в мессенджере (Telegram, WhatsApp и т. д.)",
  banking: "банковские или карточные реквизиты",
  payment_link: "ссылку на внешнюю оплату",
  bypass_intent: "предложение работать в обход платформы",
};

// ---------------------------------------------------------------------------
// Text normalisation
//
// A message is examined on four surfaces, because an evader can mix scripts
// and separators freely:
//
//   text      normalised original
//   latin     Cyrillic look-alikes folded to Latin  ("тelegram" -> "telegram")
//   cyrillic  Latin look-alikes folded to Cyrillic  ("tелеграм" -> "телеграм")
//   squashed* everything except letters and digits removed ("t-e-l-e-g-r-a-m")
// ---------------------------------------------------------------------------

const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g;

const TO_LATIN: Record<string, string> = {
  а: "a", в: "b", е: "e", ё: "e", к: "k", м: "m", н: "h", о: "o", р: "p",
  с: "c", т: "t", у: "y", х: "x", і: "i", ј: "j", ѕ: "s", ԁ: "d", ɡ: "g",
};

const TO_CYRILLIC: Record<string, string> = {
  a: "а", b: "в", c: "с", e: "е", h: "н", k: "к", m: "м",
  o: "о", p: "р", t: "т", x: "х", y: "у",
};

function normalize(input: string): string {
  return (input ?? "")
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function fold(text: string, table: Record<string, string>): string {
  let out = "";
  for (const char of text) out += table[char] ?? char;
  return out;
}

/** Strips every separator, defeating "t-e-l-e-g-r-a-m" and "t . me / user". */
function squash(text: string): string {
  return text.replace(/[^a-z0-9а-яё]/g, "");
}

// ---------------------------------------------------------------------------
// Rules
//
// Note: JavaScript's \b is ASCII-only and silently fails on Cyrillic, so every
// pattern uses explicit Unicode look-arounds instead.
// ---------------------------------------------------------------------------

type Surface = "text" | "latin" | "cyrillic" | "squashedLatin" | "squashedCyrillic";

interface Rule {
  reason: ViolationReason;
  surface: Surface;
  pattern: RegExp;
}

const rule = (reason: ViolationReason, surface: Surface, pattern: RegExp): Rule => ({
  reason,
  surface,
  pattern,
});

const EMAIL_RULES: Rule[] = [
  rule("email", "latin", /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/u),
  // john (at) example dot com  /  john[собака]mail[точка]ru
  rule(
    "email",
    "latin",
    /[a-z0-9._%+-]{2,}\s*[([{]?\s*(?:at|dog)\s*[)\]}]?\s*[a-z0-9-]{2,}\s*[([{]?\s*(?:dot|\.)\s*[)\]}]?\s*(?:com|net|org|ru|kz|io|dev|me|co|edu|info|biz)(?![\p{L}\p{N}])/u,
  ),
  rule("email", "cyrillic", /[\p{L}\p{N}._%+-]{2,}\s*[([{]?\s*(?:собака|эт)\s*[)\]}]?\s*[\p{L}\p{N}-]{2,}\s*[([{]?\s*(?:точка|\.)\s*[)\]}]?\s*(?:com|net|org|ru|kz|ком|ру|кз)(?![\p{L}\p{N}])/u),
  rule("email", "squashedLatin", /[a-z0-9]{3,}(?:at)[a-z0-9]{3,}(?:dot)(?:com|net|org|ru|kz|io|dev|me)/u),
];

const MESSENGER_RULES: Rule[] = [
  rule(
    "messenger",
    "latin",
    /(?<![\p{L}\p{N}_])(?:telegram|telegramm|whatsapp|whats\s?app|watsapp|viber|skype|zangi|botim)(?![\p{L}\p{N}_])/u,
  ),
  rule(
    "messenger",
    "cyrillic",
    /(?<![\p{L}\p{N}_])(?:телеграм{1,2}|телега|телеге|телегу|телегой|телеграмме|вотсап{1,2}|ватсап{1,2}|вацап|воцап|вайбер|скайп|аська)(?![\p{L}\p{N}_])/u,
  ),
  rule(
    "messenger",
    "latin",
    /(?:t\.me\/|wa\.me\/|api\.whatsapp\.com|telegram\.me\/|discord\.gg\/|m\.me\/|instagram\.com\/|vk\.com\/|facebook\.com\/)/u,
  ),
  rule("messenger", "squashedLatin", /(?:telegram|whatsapp|tme[a-z0-9_]{3,})/u),
  rule("messenger", "squashedCyrillic", /(?:телеграм|вотсап|ватсап|вацап)/u),
  // "tg: @user", "тг — user", "вотс @user"
  rule(
    "messenger",
    "cyrillic",
    /(?<![\p{L}\p{N}_])(?:тг|вотс)(?![\p{L}\p{N}_])\s*[:\-—–]?\s*@?[\p{L}\p{N}_]{3,32}(?![\p{L}\p{N}_])/u,
  ),
];

/**
 * On a development marketplace a messenger name is often part of the work
 * itself ("нужен Telegram bot", "WhatsApp Business API integration").  When the
 * message reads like that, a bare messenger mention is not treated as an
 * attempt to exchange contacts — unless it also carries a handle or a link,
 * which the rules above detect separately.
 */
const TECHNICAL_CONTEXT =
  /(?:\bbot\b|бот|\bapi\b|апи|\bsdk\b|webhook|вебхук|integrat|интеграц|parser|парсер|scraper|скрап|mini\s?app|мини\s?прил|рассылк|newsletter|notification|уведомл|library|библиотек|аккаунт\w*\s+клиент)/iu;

const HANDLE_OR_LINK =
  /(?:t\.me\/|wa\.me\/|telegram\.me\/|api\.whatsapp\.com|discord\.gg\/|(?:^|\s)@[a-z0-9_]{3,32}(?![\w/-])|\+?\d[\d\s\-().]{7,})/u;

const BANKING_RULES: Rule[] = [
  rule(
    "banking",
    "latin",
    /(?<![\p{L}\p{N}_])(?:kaspi|halyk|jusan|forte\s?bank|tinkoff|sberbank|sber\s?bank|alfa\s?bank|iban|bic\s?code|swift\s?(?:code|bic)|routing\s?number|bank\s?account|card\s?number)(?![\p{L}\p{N}_])/u,
  ),
  rule(
    "banking",
    "cyrillic",
    /(?<![\p{L}\p{N}_])(?:каспи(?:\s?голд)?|халык|жусан|фортебанк|тинькоф{1,2}|сбербанк|сбер|альфа-?банк|реквизит[а-яё]*|номер[а-яё]*\s+карт[а-яё]*|номер[а-яё]*\s+сч[её]т[а-яё]*|свифт|иик)(?![\p{L}\p{N}_])/u,
  ),
  // Kazakh IBAN and 13–19 digit card numbers written in groups
  rule("banking", "latin", /(?<![\p{L}\p{N}])kz\s?\d{2}\s?[a-z0-9]{2}[a-z0-9\s]{10,20}(?![\p{L}\p{N}])/u),
  rule("banking", "latin", /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{2,7}(?!\d)/u),
  rule("banking", "squashedCyrillic", /(?:каспиголд|номеркарты|реквизиты)/u),
];

const PAYMENT_RULES: Rule[] = [
  rule(
    "payment_link",
    "latin",
    /(?<![\p{L}\p{N}_])(?:paypal|payoneer|revolut|qiwi|yoomoney|webmoney|payeer|donationalerts|boosty|patreon|ko-?fi|western\s?union|usdt|trc20|erc20|bitcoin|binance)(?![\p{L}\p{N}_])/u,
  ),
  rule(
    "payment_link",
    "cyrillic",
    /(?<![\p{L}\p{N}_])(?:киви|юмани|ю-?мани|вебмани|биткоин|золотая\s?корона|денежн[а-яё]*\s+перевод[а-яё]*)(?![\p{L}\p{N}_])/u,
  ),
  rule(
    "payment_link",
    "latin",
    /(?:paypal\.me\/|kaspi\.kz|halykbank\.kz|wise\.com|revolut\.me\/|pay\.[a-z]{2,6}\/|\/donate(?![\p{L}])|\/checkout(?![\p{L}]))/u,
  ),
];

const BYPASS_RULES: Rule[] = [
  rule(
    "bypass_intent",
    "cyrillic",
    /(?:мимо\s+(?:платформ[а-яё]*|сайт[а-яё]*|биржи)|вне\s+платформ[а-яё]*|без\s+комисси[а-яё]*|обойти\s+комисси[а-яё]*|обойд[её]м\s+комисси[а-яё]*|минуя\s+(?:платформ[а-яё]*|сайт[а-яё]*)|не\s+через\s+(?:платформ[а-яё]*|сайт|биржу))/u,
  ),
  rule(
    "bypass_intent",
    "cyrillic",
    /(?:напрямую\s+(?:оплат[а-яё]*|заплат[а-яё]*|перевед[а-яё]*|работ[а-яё]*|договор[а-яё]*)|(?:оплат[а-яё]*|заплат[а-яё]*|плати[а-яё]*|перевед[а-яё]*|работать|договоримся)\s+напрямую)/u,
  ),
  rule(
    "bypass_intent",
    "cyrillic",
    /(?:на\s+карт[уые](?![\p{L}])|перевед[а-яё]*\s+на\s+карт[а-яё]*|скин[а-яё]*\s+(?:мне\s+)?(?:номер|карту|реквизит[а-яё]*|телефон|почт[а-яё]*|контакт[а-яё]*)|дай\s+(?:мне\s+)?(?:свой\s+)?(?:номер|телефон|контакт[а-яё]*|почт[а-яё]*)|ваш\s+(?:номер|телефон)(?![\p{L}])|мой\s+(?:номер|телефон)(?![\p{L}])|напиши\s+мне\s+(?:в|на)(?![\p{L}])|свяж[а-яё]*\s+со\s+мной\s+(?:в|на|через))/u,
  ),
  rule(
    "bypass_intent",
    "latin",
    /(?:off[\s-]?platform|outside\s+(?:the\s+)?platform|avoid\s+(?:the\s+)?(?:fee|commission)|skip\s+(?:the\s+)?(?:fee|commission)|pay\s+(?:me\s+)?directly|direct\s+payment|contact\s+me\s+(?:on|at|via)|reach\s+me\s+(?:on|at)|my\s+(?:phone|number|email)\s+is|send\s+me\s+your\s+(?:phone|number|email))/u,
  ),
];

const ALL_RULES: Rule[] = [
  ...EMAIL_RULES,
  ...MESSENGER_RULES,
  ...BANKING_RULES,
  ...PAYMENT_RULES,
  ...BYPASS_RULES,
];

// ---------------------------------------------------------------------------
// Phone numbers
// ---------------------------------------------------------------------------

/**
 * Collapses separators sitting between two digits, so a grouped number such as
 * "+7 (707) 123-45-67" becomes one run, while "Python 3.12" and "10 дней" stay
 * far below the 9 digit threshold.
 */
function collapseDigitGroups(text: string): string {
  let previous = "";
  let current = text;
  for (let i = 0; i < 8 && current !== previous; i++) {
    previous = current;
    current = current.replace(/(\d)[ \t\-().]{1,3}(\d)/g, "$1$2");
  }
  return current;
}

/** Long digit runs that are clearly money, not a phone number. */
const MONEY_CONTEXT = [
  /[$€₽₸]\s?\+?\d{9,15}/u,
  /\+?\d{9,15}\s*(?:тг|тенге|₸|руб[а-яё]*|usd|eur|kzt|доллар[а-яё]*|евро|\$)/u,
  /(?:бюджет|цена|стоимость|сумма|budget|price|amount|total)[^\d]{0,12}\d{9,15}/u,
];

function detectPhone(text: string): string | null {
  const collapsed = collapseDigitGroups(text);
  const match = collapsed.match(/(?:^|[^\d])(\+?\d{9,15})(?:[^\d]|$)/u);
  if (!match) return null;
  if (MONEY_CONTEXT.some((pattern) => pattern.test(collapsed))) return null;
  return match[1] ?? null;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

function excerptOf(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}…` : trimmed;
}

/** Inspects a message and reports every policy match it contains. */
export function inspectMessage(input: string): GuardResult {
  const text = normalize(input);
  if (!text) return { blocked: false, reasons: [], matches: [] };

  const latin = fold(text, TO_LATIN);
  const cyrillic = fold(text, TO_CYRILLIC);
  const surfaces: Record<Surface, string> = {
    text,
    latin,
    cyrillic,
    squashedLatin: squash(latin),
    squashedCyrillic: squash(cyrillic),
  };

  const hasHandleOrLink = HANDLE_OR_LINK.test(latin);
  const isTechnicalTalk =
    !hasHandleOrLink && (TECHNICAL_CONTEXT.test(text) || TECHNICAL_CONTEXT.test(latin));

  const matches: GuardMatch[] = [];
  for (const { reason, surface, pattern } of ALL_RULES) {
    if (reason === "messenger" && isTechnicalTalk) continue;
    const found = surfaces[surface].match(pattern);
    if (!found) continue;
    matches.push({ reason, label: REASON_LABELS[reason], excerpt: excerptOf(found[0]) });
  }

  const phone = detectPhone(latin);
  if (phone) matches.push({ reason: "phone", label: REASON_LABELS.phone, excerpt: excerptOf(phone) });

  const reasons = [...new Set(matches.map((match) => match.reason))];
  return { blocked: reasons.length > 0, reasons, matches };
}

/** Convenience wrapper: `true` when the message may be delivered. */
export function isMessageAllowed(input: string): boolean {
  return !inspectMessage(input).blocked;
}

/** The explanation shown to the sender when their message is rejected. */
export function guardMessage(reasons: ViolationReason[], locale: "en" | "ru" = "en"): string {
  const labels = locale === "ru" ? REASON_LABELS_RU : REASON_LABELS;
  const listed = reasons.map((reason) => labels[reason]).join(", ");
  return locale === "ru"
    ? `Сообщение не отправлено: оно содержит ${listed}. Общение и оплата проходят внутри DevMarket — так защищены обе стороны сделки.`
    : `Message not sent: it contains ${listed}. Communication and payment stay inside DevMarket — that is what protects both sides of the deal.`;
}
