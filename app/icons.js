// PrintPrompt web — icone a linea (stile "Bobina blu"), al posto delle emoji.
// ic("chat") restituisce un <svg> che prende il colore del testo intorno (currentColor).
const P = {
  explore: "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z|M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  requests: "M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21z|M10 8h4|M10 12h4",
  chat: "M4 5h16v11H9l-5 4z",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6",
  shield: "M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z|m20 20-3.5-3.5",
  locate: "M3 11 21 3l-8 18-2-8z",
  filter: "M4 6h9|M19 6h1|M4 12h3|M11 12h9|M4 18h11|M19 18h1|M14 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0|M7 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0|M14 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0",
  upload: "M12 15V4|M7 9l5-5 5 5|M5 20h14",
  sparkle: "M12 3l2.2 5.3L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.7z",
  megaphone: "M4 10v4h3l6 4V6L7 10z|M17 9a4 4 0 0 1 0 6",
  calc: "M6 3h12v18H6z|M9 7h6|M9 11h0|M12 11h0|M15 11h0|M9 15h0|M12 15h0|M15 15h0",
  printer: "M7 8V3h10v5|M5 8h14v8H5z|M8 14h8v7H8z",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  card: "M3 6h18v12H3z|M3 10h18|M7 15h4",
  box: "M12 3 3 7.5v9L12 21l9-4.5v-9z|M3 7.5 12 12l9-4.5|M12 12v9",
  gift: "M4 10h16v10H4z|M3 7h18v3H3z|M12 7v13|M12 7c-2 0-4-1-4-2.5S10 3 12 7c2-4 4-3 4-1.5S14 7 12 7z",
  wrench: "M15 4a5 5 0 0 0-4.6 6.9L4 17.3 6.7 20l6.4-6.4A5 5 0 0 0 20 9l-3 1-2-2 1-3z",
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z|M9 4v14|M15 6v14",
  phone: "M7 2h10v20H7z|M11 18h2",
};
export const ic = (name, size = 22) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(P[name] || P.box).split("|").map((d) => `<path d="${d}"/>`).join("")}</svg>`;
