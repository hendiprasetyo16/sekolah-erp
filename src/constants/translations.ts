// src/constants/translations.ts
import { id } from './locales/id';
import { en } from './locales/en';

export const translations = {
  id,
  en,
} as const;

// Generate type from translation keys
type NestedKeyOf<ObjectType extends object> = {
  [Key in keyof ObjectType & string]: ObjectType[Key] extends object
    ? `${Key}.${NestedKeyOf<ObjectType[Key]>}`
    : Key;
}[keyof ObjectType & string];

type DeepStringStructure<T> = {
  [K in keyof T]: T[K] extends object ? DeepStringStructure<T[K]> : string;
};

// Compile-time guard: memaksa struktur key `en` 100% sinkron dengan `id`
const _verifyEnglishParity: DeepStringStructure<typeof translations.id> =
  translations.en;
void _verifyEnglishParity;

export type TranslationKey = NestedKeyOf<typeof translations.id>;
export type EnumCategory = keyof typeof translations.id.enums & string;

/**
 * Helper type-safe untuk memetakan nilai enum/constraint database ke TranslationKey.
 * Contoh pemakaian:
 *   const key = getEnumKey('billStatus', bill.status, 'BELUM_BAYAR');
 *   return key ? t(key) : bill.status;
 */
export function getEnumKey<C extends EnumCategory>(
  category: C,
  value: string | null | undefined,
  fallback?: keyof (typeof translations.id.enums)[C] & string
): TranslationKey | null {
  if (!value) {
    return fallback ? (`enums.${category}.${fallback}` as TranslationKey) : null;
  }
  const bucket = translations.id.enums[category];
  if (Object.hasOwn(bucket, value)) {
    return `enums.${category}.${value}` as TranslationKey;
  }
  return fallback ? (`enums.${category}.${fallback}` as TranslationKey) : null;
}