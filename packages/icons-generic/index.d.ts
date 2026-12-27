declare const pack: {
  prefix: string;
  title: string;
  license: { spdx: string; attribution: string };
  format: 'svg';
  themable: true;
  aliases: Record<string, string>;
  icons: Record<string, string>;
};
export default pack;
