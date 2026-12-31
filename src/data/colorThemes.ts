import type { ColorThemeId } from '../types/models';

export interface ColorThemeOption {
  id: ColorThemeId;
  nameArabic: string;
  subtitleArabic: string;
  swatchLight: string;
  swatchDark: string;
  metaBgLight: string;
  metaBgDark: string;
}

export const COLOR_THEMES: ColorThemeOption[] = [
  {
    id: 'emerald',
    nameArabic: 'الأخضر الزمردي',
    subtitleArabic: 'الأصلي الهادئ',
    swatchLight: '#0f4c3a',
    swatchDark: '#2b5c4c',
    metaBgLight: '#FAF8F3',
    metaBgDark: '#0C1210',
  },
  {
    id: 'blue',
    nameArabic: 'الأزرق الملكي',
    subtitleArabic: 'أزرق سماوي هادئ',
    swatchLight: '#1b4d89',
    swatchDark: '#2c5b96',
    metaBgLight: '#F6F8FC',
    metaBgDark: '#0B1019',
  },
  {
    id: 'crimson',
    nameArabic: 'الأحمر العنابي',
    subtitleArabic: 'ياقوتي عميق',
    swatchLight: '#8c2232',
    swatchDark: '#943444',
    metaBgLight: '#FBF7F7',
    metaBgDark: '#140D0F',
  },
  {
    id: 'black',
    nameArabic: 'الأسود الفخم',
    subtitleArabic: 'فحمي / أسود OLED',
    swatchLight: '#181a1d',
    swatchDark: '#000000',
    metaBgLight: '#F6F6F5',
    metaBgDark: '#000000',
  },
];

export function getColorThemeOption(id?: ColorThemeId): ColorThemeOption {
  return COLOR_THEMES.find((t) => t.id === id) ?? COLOR_THEMES[0];
}
