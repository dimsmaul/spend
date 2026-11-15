import type { TranslationDictionary } from "@/i18n/types";

export const en: TranslationDictionary = {
  theme: {
    menu: "Theme & background",
    title: "Theme & Background",
    desc: "Pick the colour mode and what sits behind the glass.",
    modeLabel: "Colour mode",
    backgroundLabel: "Background colours",
    imageLabel: "Your own picture",
    upload: "Upload picture",
    reset: "Reset to default",
    uploadHint: "Image files up to 5 MB. Stored in your Supabase Storage.",
    presets: {
      aurora: "Aurora",
      sunset: "Sunset",
      ocean: "Ocean",
      forest: "Forest",
      lavender: "Lavender",
      mono: "Mono",
    },
    errors: {
      notImage: "Choose an image file.",
      tooLarge: "The picture is larger than 5 MB.",
    },
  },
};

export const id: TranslationDictionary = {
  theme: {
    menu: "Tema & latar",
    title: "Tema & Latar",
    desc: "Pilih mode warna dan apa yang ada di belakang kaca.",
    modeLabel: "Mode warna",
    backgroundLabel: "Warna latar",
    imageLabel: "Gambarmu sendiri",
    upload: "Unggah gambar",
    reset: "Kembalikan ke bawaan",
    uploadHint: "File gambar maksimal 5 MB. Disimpan di Supabase Storage-mu.",
    presets: {
      aurora: "Aurora",
      sunset: "Senja",
      ocean: "Laut",
      forest: "Hutan",
      lavender: "Lavender",
      mono: "Mono",
    },
    errors: {
      notImage: "Pilih file gambar.",
      tooLarge: "Gambar lebih dari 5 MB.",
    },
  },
};
