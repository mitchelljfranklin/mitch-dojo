import {
  defaultLocale,
  isLocale,
  LOCALE_COOKIE,
  type Locale,
} from "@/lib/i18n/config";

export function resolveGlobalErrorLocale(
  cookieHeader: string | undefined,
): Locale {
  if (!cookieHeader) return defaultLocale;
  const prefix = `${LOCALE_COOKIE}=`;
  const entry = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!entry) return defaultLocale;
  let value: string;
  try {
    value = decodeURIComponent(entry.slice(prefix.length));
  } catch {
    return defaultLocale;
  }
  return isLocale(value) ? value : defaultLocale;
}

// The global error boundary replaces the root layout, so the normal
// next-intl request provider is unavailable. Keep this small subset in sync
// with the Errors namespace (guarded by global-error-messages.test.ts).
export const GLOBAL_ERROR_MESSAGES: Record<
  Locale,
  {
    title: string;
    description: string;
    tryAgain: string;
    reference: string;
  }
> = {
  en: {
    title: "Something went wrong",
    description:
      "An unexpected error occurred. Please try again or contact support.",
    tryAgain: "Try again",
    reference: "Error reference: {digest}",
  },
  es: {
    title: "Algo salió mal",
    description:
      "Se produjo un error inesperado. Inténtalo de nuevo o contacta con soporte.",
    tryAgain: "Reintentar",
    reference: "Referencia del error: {digest}",
  },
  pt: {
    title: "Algo deu errado",
    description:
      "Ocorreu um erro inesperado. Tente novamente ou entre em contato com o suporte.",
    tryAgain: "Tente novamente",
    reference: "Referência do erro: {digest}",
  },
  fr: {
    title: "Quelque chose s'est mal passé",
    description:
      "Une erreur inattendue s'est produite. Veuillez réessayer ou contacter l'assistance.",
    tryAgain: "Essayer à nouveau",
    reference: "Référence de l'erreur : {digest}",
  },
  de: {
    title: "Etwas ist schief gelaufen",
    description:
      "Es ist ein unerwarteter Fehler aufgetreten. Bitte versuchen Sie es erneut oder wenden Sie sich an den Support.",
    tryAgain: "Versuchen Sie es erneut",
    reference: "Fehlerreferenz: {digest}",
  },
  it: {
    title: "Qualcosa è andato storto",
    description:
      "Si è verificato un errore imprevisto. Riprova o contatta l'assistenza.",
    tryAgain: "Riprova",
    reference: "Riferimento errore: {digest}",
  },
  ja: {
    title: "何か問題が発生しました",
    description:
      "予期しないエラーが発生しました。もう一度試すか、サポートにお問い合わせください。",
    tryAgain: "もう一度やり直してください",
    reference: "エラー参照: {digest}",
  },
  ko: {
    title: "문제가 발생했습니다.",
    description:
      "예상치 못한 오류가 발생했습니다. 다시 시도하거나 지원팀에 문의하세요.",
    tryAgain: "다시 시도하세요",
    reference: "오류 참조: {digest}",
  },
  zh: {
    title: "出了点问题",
    description: "发生意外错误。请重试或联系支持人员。",
    tryAgain: "再试一次",
    reference: "错误参考：{digest}",
  },
  ar: {
    title: "حدث خطأ ما",
    description: "حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى أو الاتصال بالدعم.",
    tryAgain: "حاول ثانية",
    reference: "مرجع الخطأ: {digest}",
  },
  hi: {
    title: "कुछ गलत हो गया",
    description: "एक अप्रत्याशित त्रुटि हुई। कृपया पुनः प्रयास करें या सहायता से संपर्क करें।",
    tryAgain: "पुनः प्रयास करें",
    reference: "त्रुटि संदर्भ: {digest}",
  },
  ru: {
    title: "Что-то пошло не так",
    description:
      "Произошла непредвиденная ошибка. Пожалуйста, попробуйте еще раз или обратитесь в службу поддержки.",
    tryAgain: "Попробуйте еще раз",
    reference: "Код ошибки: {digest}",
  },
};
