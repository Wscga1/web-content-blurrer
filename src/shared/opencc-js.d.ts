declare module 'opencc-js' {
  export type Locale = 'cn' | 'tw' | 'hk' | 'jp' | 't';
  export function Converter(options: { from: Locale; to: Locale }): (text: string) => string;
}
