/* =========================================================
   Digital Artist Research Survey — Aokira Research Project
   Developer: Aokira / Firman
   Supabase database, private artwork storage & certificate hook
   ========================================================= */

(() => {
  "use strict";

  /* ==================== KONFIGURASI SUPABASE ====================
     Ganti dua nilai di bawah dengan Project URL dan Anon Public Key
     dari Supabase Dashboard -> Settings -> API.
     JANGAN PERNAH menaruh service_role key atau API key email di sini.
  ================================================================ */
  const SUPABASE_CONFIG = {
    url: "https://dsmoysaunyacemlfmfvr.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRzbW95c2F1bnlhY2VtbGZtZnZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwMzU3MjgsImV4cCI6MjExMzYxMTcyOH0.1ChTT9hDiemC4lvjD6lAwkVf9xZDBE_M-NySAboLoQA",
    tableName: "survey_responses",
    artworkBucket: "artworks",
    maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB
    allowedExtensions: ["jpg", "jpeg", "png", "webp"],

    // Ubah ke true HANYA setelah Edge Function "send-certificate" sudah aktif
    enableCertificateEdgeFunction: false,
    certificateFunctionName: "send-certificate",
  };

  let clientInstance = null;

  /* ==================== VALIDASI KONFIGURASI ==================== */
  function isConfigured() {
    const hasUrl =
      typeof SUPABASE_CONFIG.url === "string" &&
      SUPABASE_CONFIG.url.startsWith("https://") &&
      !SUPABASE_CONFIG.url.includes("PASTE_YOUR_");

    const hasKey =
      typeof SUPABASE_CONFIG.anonKey === "string" &&
      SUPABASE_CONFIG.anonKey.length > 20 &&
      !SUPABASE_CONFIG.anonKey.includes("PASTE_YOUR_");

    return hasUrl && hasKey && Boolean(window.supabase?.createClient);
  }

  function getClient() {
    if (!isConfigured()) {
      throw new Error("Konfigurasi Supabase belum lengkap atau SDK belum dimuat.");
    }
    if (!clientInstance) {
      clientInstance = window.supabase.createClient(
        SUPABASE_CONFIG.url,
        SUPABASE_CONFIG.anonKey,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        }
      );
    }
    return clientInstance;
  }

  /* ==================== HELPERS ==================== */
  function generateCertificateNumber() {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, "0");
    const d = String(now.getUTCDate()).padStart(2, "0");
    const randomPart = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `ARP-${y}${m}${d}-${randomPart}`;
  }

  function buildArtworkPath(file) {
    const extRaw = file.name.split(".").pop()?.toLowerCase() || "png";
    const ext = SUPABASE_CONFIG.allowedExtensions.includes(extRaw) ? extRaw : "png";
    const now = new Date();
    const datePrefix = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${String(now.getUTCDate()).padStart(2, "0")}`;
    const uniqueId = typeof crypto?.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    return `${datePrefix}/${uniqueId}.${ext}`;
  }

  /* ==================== UPLOAD KARYA (BUCKET PRIVAT) ==================== */
  async function uploadArtwork(file) {
    if (!file) {
      throw new Error("File karya tidak ditemukan.");
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!SUPABASE_CONFIG.allowedExtensions.includes(ext)) {
      throw new Error("Format karya harus JPG, JPEG, PNG, atau WEBP.");
    }

    if (file.size > SUPABASE_CONFIG.maxFileSizeBytes) {
      throw new Error("Ukuran karya melebihi batas maksimal 5 MB.");
    }

    const client = getClient();
    const filePath = buildArtworkPath(file);

    const { error } = await client.storage
      .from(SUPABASE_CONFIG.artworkBucket)
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type || `image/${ext === "jpg" ? "jpeg" : ext}`,
      });

    if (error) {
      throw new Error(`Upload karya gagal: ${error.message}`);
    }

    return filePath;
  }

  /* ==================== OPTIONAL EDGE FUNCTION SERTIFIKAT ==================== */
  async function triggerCertificateEmail(client, record) {
    if (!SUPABASE_CONFIG.enableCertificateEdgeFunction) {
      return {
        certificateEmailSent: false,
        certificateStatusMessage:
          "Data survei dan karya sudah tersimpan aman. Layanan pengiriman email sertifikat otomatis belum diaktifkan, sehingga sertifikat berstatus menunggu pemrosesan oleh penyelenggara.",
      };
    }

    try {
      const { data, error } = await client.functions.invoke(
        SUPABASE_CONFIG.certificateFunctionName,
        {
          body: {
            participant_name: record.participant_name,
            email: record.email,
            certificate_number: record.certificate_number,
            submitted_at: record.submitted_at,
          },
        }
      );

      if (error || data?.sent !== true) {
        return {
          certificateEmailSent: false,
          certificateStatusMessage:
            "Survei berhasil tersimpan, tetapi pengiriman email sertifikat belum terkonfirmasi. Penyelenggara akan memproses sertifikat Anda secara manual.",
        };
      }

      return {
        certificateEmailSent: true,
        certificateStatusMessage: null,
      };
    } catch {
      return {
        certificateEmailSent: false,
        certificateStatusMessage:
          "Survei berhasil tersimpan, tetapi layanan email sedang tidak dapat dijangkau. Sertifikat akan diproses kemudian.",
      };
    }
  }

  /* ==================== SUBMIT SURVEI ==================== */
  async function submitSurvey(payload, artworkFile) {
    const client = getClient();

    // 1. Upload karya ke bucket privat terlebih dahulu
    const artworkPath = await uploadArtwork(artworkFile);

    // 2. Siapkan record untuk tabel survey_responses
    const certificateNumber = generateCertificateNumber();
    const record = {
      participant_name: payload.participant_name,
      email: payload.email,
      artist_username: payload.artist_username || null,
      experience: payload.experience,
      drawing_application: payload.drawing_application,
      art_genre: payload.art_genre,
      answers: payload.answers,
      artwork_path: artworkPath,
      artwork_description: payload.artwork_description,
      consent_internal_analysis: payload.consent_internal_analysis,
      consent_publication: payload.consent_publication,
      follow_up_consent: payload.follow_up_consent,
      submitted_at: payload.submitted_at,
      completion_status: payload.completion_status,
      certificate_number: certificateNumber,
      certificate_email_status: "pending",
    };

    // Penting: jangan gunakan .select() agar RLS tidak perlu membuka izin baca publik
    const { error } = await client
      .from(SUPABASE_CONFIG.tableName)
      .insert(record);

    if (error) {
      throw new Error(`Penyimpanan data survei gagal: ${error.message}`);
    }

    // 3. Panggil Edge Function sertifikat jika sudah diaktifkan
    const certResult = await triggerCertificateEmail(client, record);

    return {
      certificateNumber,
      artworkPath,
      certificateEmailSent: certResult.certificateEmailSent,
      certificateStatusMessage: certResult.certificateStatusMessage,
    };
  }

  /* ==================== PUBLIC API ==================== */
  window.AokiraSupabase = {
    isConfigured,
    submitSurvey,
  };
})();
