import type { TranslationDictionary } from "@/i18n/types";

// Same wording as the mobile app, except where the web opens a link instead of an app.
export const en: TranslationDictionary = {
  bots: {
    title: "Bots",
    description: "Send a receipt photo to a bot. It lands in the Inbox, and nothing is recorded until you approve it.",
    connect: "Connect",
    disconnect: "Disconnect",
    disconnectConfirm: "Disconnect {name}? Photos sent there will be ignored.",
    connectedAs: "Connected as {label}",
    firstTime: "Needs a one-time setup. Click Connect.",
    replace: "Change bot settings",
    linkReady: "Your linking link is ready. It works for 10 minutes.",
    open: "Open {name}",
    privacy:
      "Unlike scanning in the app, a photo sent to a bot goes through the chat service and an AI provider. It is stored privately and deleted after about 7 days.",
    hint: {
      telegram: "Telegram opens. Tap Start.",
      discord: "Discord opens. Click Authorize, then use /struk.",
      whatsapp: "WhatsApp opens with the message ready. Tap Send.",
    },
    setup: {
      open: "Open {name} setup",
      errFill: "Fill in every field.",
      steps: {
        telegram: "Once, for everyone: in @BotFather send /newbot, copy the token and paste it here.",
        discord:
          "Once, for everyone: create an application. Copy the token from the Bot page and the client secret from the OAuth2 page.",
        whatsapp:
          "Once, for everyone: in your Meta app, copy the values from WhatsApp > API Setup and the app secret from App settings > Basic. Use a permanent token.",
      },
      fields: {
        token: "Token",
        bot_token: "Bot token",
        client_secret: "Client secret",
        phone_number_id: "Phone number ID",
        waba_id: "WhatsApp Business Account ID",
        app_secret: "App secret",
      },
      manual: {
        discord: "One step Discord only allows by hand: under OAuth2 > Redirects, add this address and save.",
        whatsapp:
          'Meta did not accept the automatic setup. Under WhatsApp > Configuration > Webhook, enter these and subscribe to "messages".',
      },
      manualDone: "I added it",
      values: {
        redirect_url: "Redirect address",
        callback_url: "Callback URL",
        verify_token: "Verify token",
      },
    },
    errors: {
      invalid_input: "One of the values is not in the right form.",
      bad_token: "That token was not accepted.",
      bad_secret: "That secret was not accepted.",
      platform_failed: "The chat service refused the setup. Check the values and try again.",
      not_deployed: 'The bot server is not deployed yet. Deploy the "bot" Edge Function in Supabase.',
      not_signed_in: "Your session has ended. Please sign in again.",
      not_allowed: "This account is not allowed to use bots.",
      not_configured: "This bot is not set up on the server yet.",
      not_found: "Not found.",
      rate_limited: "Too many requests. Try again later.",
      photo_gone: "The photo is no longer available. Photos are deleted after 7 days.",
      failed: "The request failed. Try again.",
    },
  },
};

export const id: TranslationDictionary = {
  bots: {
    title: "Bot",
    description: "Kirim foto struk ke bot. Hasilnya masuk Inbox, dan belum dicatat sebelum kamu approve.",
    connect: "Hubungkan",
    disconnect: "Putuskan",
    disconnectConfirm: "Putuskan {name}? Foto yang dikirim ke sana akan diabaikan.",
    connectedAs: "Terhubung sebagai {label}",
    firstTime: "Perlu setup sekali. Klik Hubungkan.",
    replace: "Ganti pengaturan bot",
    linkReady: "Link untuk menghubungkan sudah siap. Berlaku 10 menit.",
    open: "Buka {name}",
    privacy:
      "Beda dengan scan di app, foto yang dikirim ke bot melewati layanan chat dan penyedia AI. Foto disimpan privat dan dihapus setelah sekitar 7 hari.",
    hint: {
      telegram: "Telegram terbuka. Tap Start.",
      discord: "Discord terbuka. Klik Authorize, lalu pakai /struk.",
      whatsapp: "WhatsApp terbuka dengan pesan siap kirim. Tap Kirim.",
    },
    setup: {
      open: "Buka setup {name}",
      errFill: "Isi semua kolom.",
      steps: {
        telegram: "Sekali saja, untuk semua anggota: di @BotFather kirim /newbot, copy tokennya, lalu paste di sini.",
        discord:
          "Sekali saja, untuk semua anggota: buat application. Copy token dari halaman Bot dan client secret dari halaman OAuth2.",
        whatsapp:
          "Sekali saja, untuk semua anggota: di app Meta, copy nilai dari WhatsApp > API Setup dan app secret dari App settings > Basic. Pakai token permanen.",
      },
      fields: {
        token: "Token",
        bot_token: "Bot token",
        client_secret: "Client secret",
        phone_number_id: "Phone number ID",
        waba_id: "WhatsApp Business Account ID",
        app_secret: "App secret",
      },
      manual: {
        discord: "Satu langkah ini hanya bisa manual di Discord: di OAuth2 > Redirects, tambahkan alamat ini lalu simpan.",
        whatsapp:
          'Meta menolak setup otomatis. Di WhatsApp > Configuration > Webhook, isi nilai ini lalu subscribe "messages".',
      },
      manualDone: "Sudah ditambahkan",
      values: {
        redirect_url: "Alamat redirect",
        callback_url: "Callback URL",
        verify_token: "Verify token",
      },
    },
    errors: {
      invalid_input: "Salah satu nilai formatnya tidak sesuai.",
      bad_token: "Token itu ditolak.",
      bad_secret: "Secret itu ditolak.",
      platform_failed: "Layanan chat menolak setup. Cek nilainya lalu coba lagi.",
      not_deployed: 'Server bot belum di-deploy. Deploy Edge Function "bot" di Supabase.',
      not_signed_in: "Sesi sudah berakhir. Silakan masuk lagi.",
      not_allowed: "Akun ini tidak diizinkan memakai bot.",
      not_configured: "Bot ini belum disetel di server.",
      not_found: "Tidak ditemukan.",
      rate_limited: "Terlalu banyak permintaan. Coba lagi nanti.",
      photo_gone: "Foto sudah tidak tersedia. Foto dihapus setelah 7 hari.",
      failed: "Permintaan gagal. Coba lagi.",
    },
  },
};
