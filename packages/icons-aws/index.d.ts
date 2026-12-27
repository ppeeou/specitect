declare const pack: {
  prefix: string;
  title: string;
  license: { spdx: string; url: string; attribution: string };
  format: 'iconify' | 'svg';
  aliases: Record<string, string>;
  data?: { icons: Record<string, { body: string; width?: number; height?: number }> };
  icons?: Record<string, string>;
};
export default pack;
