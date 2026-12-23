/* =========================================================
   Digital Artist Research Survey — Aokira Research Project
   Developer: Aokira / Firman
   Core client-side logic, validation, navigation & interactions
   ========================================================= */

(() => {
  "use strict";

  /* ==================== CONFIGURATION ==================== */
  const CONFIG = {
    sessionKey: "aokira_survey_draft_v1",
    maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB (ubah di sini jika ingin batas berbeda)
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
    allowedExtensions: ["jpg", "jpeg", "png", "webp"],
    totalSteps: 7,
  };

  /* ==================== STATE ==================== */
  const state = {
    currentView: "landing", // landing | notice | survey | success
    currentStep: 0,         // 0..6
    maxVisitedStep: 0,
    selectedFile: null,
    previewUrl: null,
    isDirty: false,
    isSubmitting: false,
    hasSubmitted: false,
  };

  /* ==================== DOM REFERENCES ==================== */
  const dom = {
    header: document.getElementById("siteHeader"),
    headerStepBadge: document.getElementById("headerStepBadge"),
    brandHomeBtn: document.getElementById("brandHomeBtn"),

    views: {
      landing: document.getElementById("viewLanding"),
      notice: document.getElementById("viewNotice"),
      survey: document.getElementById("viewSurvey"),
      success: document.getElementById("viewSuccess"),
    },

    startSurveyBtn: document.getElementById("startSurveyBtn"),
    noticeBackBtn: document.getElementById("noticeBackBtn"),
    noticeContinueBtn: document.getElementById("noticeContinueBtn"),
    backToHomeBtn: document.getElementById("backToHomeBtn"),

    form: document.getElementById("surveyForm"),
    panels: Array.from(document.querySelectorAll(".step-panel")),
    stepPills: Array.from(document.querySelectorAll(".step-pill")),

    progressStepText: document.getElementById("progressStepText"),
    progressStepTitle: document.getElementById("progressStepTitle"),
    progressPercentText: document.getElementById("progressPercentText"),
    progressBarTrack: document.getElementById("progressBarTrack"),
    progressBarFill: document.getElementById("progressBarFill"),

    prevStepBtn: document.getElementById("prevStepBtn"),
    nextStepBtn: document.getElementById("nextStepBtn"),
    submitSurveyBtn: document.getElementById("submitSurveyBtn"),

    // Conditional inputs
    q4OtherCheck: document.getElementById("q4OtherCheck"),
    q4OtherWrap: document.getElementById("q4OtherWrap"),
    q4OtherInput: document.getElementById("q4_apps_other"),
    q5Select: document.getElementById("q5_genre"),
    q5OtherWrap: document.getElementById("q5OtherWrap"),
    q5OtherInput: document.getElementById("q5_genre_other"),
    q14Radios: Array.from(document.querySelectorAll('input[name="q14_has_custom_brush"]')),
    q14DetailWrap: document.getElementById("q14DetailWrap"),
    q14DetailInput: document.getElementById("q14_custom_brush_detail"),

    // Upload elements
    maxFileSizeLabel: document.getElementById("maxFileSizeLabel"),
    uploadZone: document.getElementById("uploadZone"),
    uploadInput: document.getElementById("q24_artwork"),
    uploadEmptyState: document.getElementById("uploadEmptyState"),
    uploadPreviewState: document.getElementById("uploadPreviewState"),
    uploadLoadingState: document.getElementById("uploadLoadingState"),
    artworkPreviewImg: document.getElementById("artworkPreviewImg"),
    artworkFileName: document.getElementById("artworkFileName"),
    artworkFileSize: document.getElementById("artworkFileSize"),
    replaceArtworkBtn: document.getElementById("replaceArtworkBtn"),
    removeArtworkBtn: document.getElementById("removeArtworkBtn"),

    // Review summary
    reviewName: document.getElementById("reviewName"),
    reviewEmail: document.getElementById("reviewEmail"),
    reviewGenre: document.getElementById("reviewGenre"),
    reviewArtwork: document.getElementById("reviewArtwork"),

    // Success summary
    successSurveyStatus: document.getElementById("successSurveyStatus"),
    successParticipantName: document.getElementById("successParticipantName"),
    successEmail: document.getElementById("successEmail"),
    successCertNumber: document.getElementById("successCertNumber"),
    successCertStatus: document.getElementById("successCertStatus"),
    successCertNote: document.getElementById("successCertNote"),

    // Feedback overlays
    loadingOverlay: document.getElementById("loadingOverlay"),
    loadingTitle: document.getElementById("loadingTitle"),
    loadingSubtitle: document.getElementById("loadingSubtitle"),
    toastContainer: document.getElementById("toastContainer"),
  };

  /* ==================== HELPERS ==================== */
  function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  }

  function getTrimmedValue(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
  }

  function getCheckedValues(name) {
    return Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)).map(
      (input) => input.value
    );
  }

  function getSelectedRadio(name) {
    const checked = document.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : "";
  }

  function showToast(message, type = "info", duration = 3600) {
    if (!dom.toastContainer) return;
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.setAttribute("role", "status");
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add("is-leaving");
      window.setTimeout(() => toast.remove(), 240);
    }, duration);
  }

  function setLoading(isVisible, title = "Mengirim survei...", subtitle = "Mohon tunggu, jangan tutup halaman ini.") {
    if (dom.loadingTitle) dom.loadingTitle.textContent = title;
    if (dom.loadingSubtitle) dom.loadingSubtitle.textContent = subtitle;
    if (dom.loadingOverlay) dom.loadingOverlay.hidden = !isVisible;
  }

  function setFieldError(fieldKey, message) {
    const errEl = document.getElementById(`err-${fieldKey}`);
    const groupEl = document.querySelector(`.field-group[data-field="${fieldKey}"]`);
    if (errEl) errEl.textContent = message || "";
    if (groupEl) groupEl.classList.toggle("has-error", Boolean(message));
  }

  function clearStepErrors(stepIndex) {
    const panel = dom.panels[stepIndex];
    if (!panel) return;
    panel.querySelectorAll(".field-group").forEach((group) => {
      group.classList.remove("has-error");
    });
    panel.querySelectorAll(".field-error").forEach((err) => {
      err.textContent = "";
    });
  }

  /* ==================== VIEW & STEP NAVIGATION ==================== */
  function showView(viewName) {
    state.currentView = viewName;
    Object.entries(dom.views).forEach(([key, section]) => {
      if (!section) return;
      const active = key === viewName;
      section.hidden = !active;
      section.classList.toggle("is-active", active);
    });

    if (viewName === "survey") {
      dom.headerStepBadge.textContent = `Bagian ${state.currentStep + 1} / ${CONFIG.totalSteps}`;
    } else if (viewName === "notice") {
      dom.headerStepBadge.textContent = "Catatan Penting";
    } else if (viewName === "success") {
      dom.headerStepBadge.textContent = "Selesai";
    } else {
      dom.headerStepBadge.textContent = "Research Initiative";
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderStep(stepIndex) {
    const clamped = Math.max(0, Math.min(CONFIG.totalSteps - 1, stepIndex));
    state.currentStep = clamped;
    if (clamped > state.maxVisitedStep) state.maxVisitedStep = clamped;

    dom.panels.forEach((panel, idx) => {
      const isCurrent = idx === clamped;
      panel.hidden = !isCurrent;
      panel.classList.toggle("is-active", isCurrent);
    });

    const activePanel = dom.panels[clamped];
    const stepTitle = activePanel?.dataset.title || `Bagian ${clamped + 1}`;
    const percent = Math.round(((clamped + 1) / CONFIG.totalSteps) * 100);

    dom.progressStepText.textContent = `Bagian ${clamped + 1} dari ${CONFIG.totalSteps}`;
    dom.progressStepTitle.textContent = stepTitle;
    dom.progressPercentText.textContent = `${percent}%`;
    dom.progressBarTrack.setAttribute("aria-valuenow", String(percent));
    dom.progressBarFill.style.width = `${percent}%`;
    dom.headerStepBadge.textContent = `Bagian ${clamped + 1} / ${CONFIG.totalSteps}`;

    dom.stepPills.forEach((pill, idx) => {
      pill.classList.toggle("is-current", idx === clamped);
      pill.classList.toggle("is-done", idx < clamped);
    });

    dom.prevStepBtn.hidden = false;
    dom.prevStepBtn.querySelector("span").textContent =
      clamped === 0 ? "Kembali" : "Previous";

    const isLastStep = clamped === CONFIG.totalSteps - 1;
    dom.nextStepBtn.hidden = isLastStep;
    dom.submitSurveyBtn.hidden = !isLastStep;

    if (isLastStep) {
      updateReviewSummary();
    }

    saveDraftToSession();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateReviewSummary() {
    const genre = dom.q5Select.value === "Lainnya"
      ? (getTrimmedValue("q5_genre_other") || "Lainnya")
      : (dom.q5Select.value || "-");

    dom.reviewName.textContent = getTrimmedValue("q1_name") || "-";
    dom.reviewEmail.textContent = getTrimmedValue("q2_email") || "-";
    dom.reviewGenre.textContent = genre;
    dom.reviewArtwork.textContent = state.selectedFile
      ? `${state.selectedFile.name} (${formatFileSize(state.selectedFile.size)})`
      : "Belum dipilih";
  }

  /* ==================== CONDITIONAL INPUTS ==================== */
  function syncConditionalInputs() {
    const showQ4Other = Boolean(dom.q4OtherCheck?.checked);
    dom.q4OtherWrap.hidden = !showQ4Other;

    const showQ5Other = dom.q5Select?.value === "Lainnya";
    dom.q5OtherWrap.hidden = !showQ5Other;

    const hasCustomBrush = getSelectedRadio("q14_has_custom_brush") === "Ya";
    dom.q14DetailWrap.hidden = !hasCustomBrush;
  }

  /* ==================== VALIDATION ==================== */
  function validateStep(stepIndex) {
    clearStepErrors(stepIndex);
    const errors = [];

    const addError = (fieldKey, message, focusSelector) => {
      setFieldError(fieldKey, message);
      errors.push({ fieldKey, message, focusSelector });
    };

    if (stepIndex === 0) {
      const name = getTrimmedValue("q1_name");
      if (name.length < 2) {
        addError("q1_name", "Nama lengkap wajib diisi (minimal 2 karakter).", "#q1_name");
      }

      const email = getTrimmedValue("q2_email");
      if (!email) {
        addError("q2_email", "Email aktif wajib diisi untuk sertifikat.", "#q2_email");
      } else if (!isValidEmail(email)) {
        addError("q2_email", "Format email belum valid. Contoh: nama@email.com", "#q2_email");
      }

      if (!getSelectedRadio("q3_experience")) {
        addError("q3_experience", "Pilih lama pengalamanmu menekuni digital art.", 'input[name="q3_experience"]');
      }

      const apps = getCheckedValues("q4_apps");
      if (apps.length === 0) {
        addError("q4_apps", "Pilih minimal satu aplikasi menggambar.", 'input[name="q4_apps"]');
      } else if (apps.includes("Lainnya") && !getTrimmedValue("q4_apps_other")) {
        addError("q4_apps", "Sebutkan aplikasi lainnya yang kamu gunakan.", "#q4_apps_other");
      }

      const genre = dom.q5Select.value;
      if (!genre) {
        addError("q5_genre", "Pilih genre gambar utama.", "#q5_genre");
      } else if (genre === "Lainnya" && !getTrimmedValue("q5_genre_other")) {
        addError("q5_genre", "Tuliskan genre gambar lainnya.", "#q5_genre_other");
      }
    }

    if (stepIndex === 1) {
      const requiredFields = [
        ["q6_workflow", "Jelaskan tahapan menggambarmu dari awal hingga selesai."],
        ["q7_concept_sketch", "Jelaskan cara menentukan konsep dan membuat sketsa awal."],
        ["q8_lineart", "Jelaskan cara menghasilkan line art yang rapi."],
        ["q9_proportion", "Jelaskan cara memperbaiki proporsi atau bentuk yang salah."],
        ["q10_difficulty", "Ceritakan kesulitan terbesar yang sering kamu alami."],
      ];
      requiredFields.forEach(([id, msg]) => {
        if (!getTrimmedValue(id)) addError(id, msg, `#${id}`);
      });
    }

    if (stepIndex === 2) {
      const requiredFields = [
        ["q11_brushes", "Jelaskan brush yang paling sering digunakan dan fungsinya."],
        ["q12_brush_params", "Jelaskan cara menentukan ukuran brush, opacity, dan stabilizer."],
        ["q13_brush_combo", "Jelaskan cara mengombinasikan beberapa brush."],
      ];
      requiredFields.forEach(([id, msg]) => {
        if (!getTrimmedValue(id)) addError(id, msg, `#${id}`);
      });
    }

    if (stepIndex === 3) {
      const requiredFields = [
        ["q15_color_combo", "Jelaskan cara menentukan kombinasi warna yang tepat."],
        ["q16_light_shadow", "Jelaskan cara menentukan arah cahaya dan bayangan."],
        ["q17_texture_detail", "Jelaskan cara membuat tekstur dan detail."],
        ["q18_key_technique", "Tuliskan teknik yang menurutmu paling penting."],
      ];
      requiredFields.forEach(([id, msg]) => {
        if (!getTrimmedValue(id)) addError(id, msg, `#${id}`);
      });
    }

    if (stepIndex === 4) {
      const ibisFeatures = getCheckedValues("q19_ibis_features");
      const ibisNote = getTrimmedValue("q19_ibis_features_note");
      if (ibisFeatures.length === 0 && !ibisNote) {
        addError(
          "q19_ibis_features",
          "Pilih minimal satu fitur Ibis Paint X atau tuliskan keterangan di kotak catatan.",
          'input[name="q19_ibis_features"]'
        );
      }

      if (!getTrimmedValue("q20_layers_blending")) {
        addError(
          "q20_layers_blending",
          "Jelaskan penggunaan layer, clipping, dan blending mode.",
          "#q20_layers_blending"
        );
      }

      if (!getTrimmedValue("q21_helpful_tools")) {
        addError(
          "q21_helpful_tools",
          "Tuliskan fitur atau tools yang paling membantu meningkatkan kualitas gambar.",
          "#q21_helpful_tools"
        );
      }
    }

    if (stepIndex === 5) {
      if (!getTrimmedValue("q22_evaluation")) {
        addError("q22_evaluation", "Jelaskan cara mengevaluasi dan memperbaiki kesalahan gambar.", "#q22_evaluation");
      }
      if (!getTrimmedValue("q23_tips")) {
        addError("q23_tips", "Tuliskan tips atau teknik yang ingin kamu bagikan.", "#q23_tips");
      }
      if (!state.selectedFile) {
        addError("q24_artwork", "Unggah satu hasil karya digital art milikmu (JPG/PNG/WEBP).", "#q24_artwork");
      }
      if (!getTrimmedValue("q25_artwork_description")) {
        addError(
          "q25_artwork_description",
          "Jelaskan secara singkat proses dan teknik pada karya yang diunggah.",
          "#q25_artwork_description"
        );
      }
    }

    if (stepIndex === 6) {
      const consentInternal = document.getElementById("consent_internal");
      if (!consentInternal?.checked) {
        addError(
          "consent_internal",
          "Persetujuan analisis internal wajib dicentang untuk mengirim survei.",
          "#consent_internal"
        );
      }
    }

    if (errors.length > 0) {
      const first = errors[0];
      const target = document.querySelector(first.focusSelector);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        window.setTimeout(() => target.focus({ preventScroll: true }), 260);
      }
      showToast(first.message, "error");
      return false;
    }

    return true;
  }

  /* ==================== ARTWORK UPLOAD ==================== */
  function revokePreviewUrl() {
    if (state.previewUrl) {
      URL.revokeObjectURL(state.previewUrl);
      state.previewUrl = null;
    }
  }

  function resetArtworkUpload() {
    revokePreviewUrl();
    state.selectedFile = null;
    dom.uploadInput.value = "";
    dom.artworkPreviewImg.src = "";
    dom.uploadZone.classList.remove("has-file");
    dom.uploadEmptyState.hidden = false;
    dom.uploadPreviewState.hidden = true;
    dom.uploadLoadingState.hidden = true;
  }

  function handleArtworkFile(file) {
    setFieldError("q24_artwork", "");
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const validType = CONFIG.allowedMimeTypes.includes(file.type);
    const validExt = CONFIG.allowedExtensions.includes(ext);

    if (!validType && !validExt) {
      resetArtworkUpload();
      const msg = "Format file tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.";
      setFieldError("q24_artwork", msg);
      showToast(msg, "error");
      return;
    }

    if (file.size > CONFIG.maxFileSizeBytes) {
      resetArtworkUpload();
      const msg = `Ukuran file terlalu besar. Maksimal ${formatFileSize(CONFIG.maxFileSizeBytes)}.`;
      setFieldError("q24_artwork", msg);
      showToast(msg, "error");
      return;
    }

    dom.uploadEmptyState.hidden = true;
    dom.uploadPreviewState.hidden = true;
    dom.uploadLoadingState.hidden = false;

    window.setTimeout(() => {
      revokePreviewUrl();
      state.selectedFile = file;
      state.previewUrl = URL.createObjectURL(file);
      state.isDirty = true;

      dom.artworkPreviewImg.src = state.previewUrl;
      dom.artworkFileName.textContent = file.name;
      dom.artworkFileSize.textContent = formatFileSize(file.size);

      dom.uploadLoadingState.hidden = true;
      dom.uploadPreviewState.hidden = false;
      dom.uploadZone.classList.add("has-file");

      showToast("Karya berhasil dipilih dan siap dikirim.", "success", 2400);
    }, 180);
  }

  /* ==================== COLLECT PAYLOAD ==================== */
  function collectPayload() {
    const apps = getCheckedValues("q4_apps");
    const appOther = getTrimmedValue("q4_apps_other");
    const appsNormalized = apps.map((item) => (item === "Lainnya" && appOther ? `Lainnya: ${appOther}` : item));

    const genre = dom.q5Select.value === "Lainnya"
      ? `Lainnya: ${getTrimmedValue("q5_genre_other")}`
      : dom.q5Select.value;

    const answers = {
      q1_nama_lengkap: getTrimmedValue("q1_name"),
      q2_email_aktif: getTrimmedValue("q2_email"),
      q3_lama_digital_art: getSelectedRadio("q3_experience"),
      q4_aplikasi: appsNormalized,
      q5_genre_utama: genre,
      q6_tahapan_menggambar: getTrimmedValue("q6_workflow"),
      q7_konsep_dan_sketsa: getTrimmedValue("q7_concept_sketch"),
      q8_line_art_rapi: getTrimmedValue("q8_lineart"),
      q9_perbaiki_proporsi: getTrimmedValue("q9_proportion"),
      q10_kesulitan_terbesar: getTrimmedValue("q10_difficulty"),
      q11_brush_favorit: getTrimmedValue("q11_brushes"),
      q12_ukuran_opacity_stabilizer: getTrimmedValue("q12_brush_params"),
      q13_kombinasi_brush: getTrimmedValue("q13_brush_combo"),
      q14_pengaturan_brush_khusus: {
        memiliki: getSelectedRadio("q14_has_custom_brush") || "Tidak dijawab",
        penjelasan: getTrimmedValue("q14_custom_brush_detail"),
      },
      q15_kombinasi_warna: getTrimmedValue("q15_color_combo"),
      q16_cahaya_dan_bayangan: getTrimmedValue("q16_light_shadow"),
      q17_tekstur_dan_detail: getTrimmedValue("q17_texture_detail"),
      q18_teknik_paling_penting: getTrimmedValue("q18_key_technique"),
      q19_fitur_ibis_paint_x: {
        pilihan: getCheckedValues("q19_ibis_features"),
        catatan: getTrimmedValue("q19_ibis_features_note"),
      },
      q20_layer_clipping_blending: getTrimmedValue("q20_layers_blending"),
      q21_fitur_paling_membantu: getTrimmedValue("q21_helpful_tools"),
      q22_evaluasi_kesalahan: getTrimmedValue("q22_evaluation"),
      q23_tips_artist_lain: getTrimmedValue("q23_tips"),
      q24_nama_file_karya: state.selectedFile ? state.selectedFile.name : "",
      q25_penjelasan_karya: getTrimmedValue("q25_artwork_description"),
    };

    return {
      participant_name: getTrimmedValue("q1_name"),
      email: getTrimmedValue("q2_email"),
      artist_username: getTrimmedValue("artist_username") || null,
      experience: getSelectedRadio("q3_experience"),
      drawing_application: appsNormalized.join(", "),
      art_genre: genre,
      answers,
      artwork_description: getTrimmedValue("q25_artwork_description"),
      consent_internal_analysis: Boolean(document.getElementById("consent_internal")?.checked),
      consent_publication: Boolean(document.getElementById("consent_publication")?.checked),
      follow_up_consent: Boolean(document.getElementById("consent_followup")?.checked),
      submitted_at: new Date().toISOString(),
      completion_status: "completed",
    };
  }

  /* ==================== SESSION DRAFT STORAGE ==================== */
  function saveDraftToSession() {
    if (state.hasSubmitted) return;
    try {
      const data = {
        step: state.currentStep,
        textValues: {},
        radios: {},
        checkboxes: {},
      };

      dom.form.querySelectorAll("input[type='text'], input[type='email'], textarea, select").forEach((el) => {
        if (el.id) data.textValues[el.id] = el.value;
      });

      ["q3_experience", "q14_has_custom_brush"].forEach((name) => {
        data.radios[name] = getSelectedRadio(name);
      });

      data.checkboxes.q4_apps = getCheckedValues("q4_apps");
      data.checkboxes.q19_ibis_features = getCheckedValues("q19_ibis_features");
      data.checkboxes.consent_internal = Boolean(document.getElementById("consent_internal")?.checked);
      data.checkboxes.consent_publication = Boolean(document.getElementById("consent_publication")?.checked);
      data.checkboxes.consent_followup = Boolean(document.getElementById("consent_followup")?.checked);

      sessionStorage.setItem(CONFIG.sessionKey, JSON.stringify(data));
    } catch {
      // Abaikan jika browser membatasi sessionStorage
    }
  }

  function restoreDraftFromSession() {
    try {
      const raw = sessionStorage.getItem(CONFIG.sessionKey);
      if (!raw) return;
      const data = JSON.parse(raw);

      if (data.textValues) {
        Object.entries(data.textValues).forEach(([id, value]) => {
          const el = document.getElementById(id);
          if (el && typeof value === "string") el.value = value;
        });
      }

      if (data.radios) {
        Object.entries(data.radios).forEach(([name, value]) => {
          if (!value) return;
          const radio = document.querySelector(`input[name="${name}"][value="${CSS.escape(value)}"]`);
          if (radio) radio.checked = true;
        });
      }

      if (data.checkboxes) {
        ["q4_apps", "q19_ibis_features"].forEach((name) => {
          const values = Array.isArray(data.checkboxes[name]) ? data.checkboxes[name] : [];
          values.forEach((value) => {
            const box = document.querySelector(`input[name="${name}"][value="${CSS.escape(value)}"]`);
            if (box) box.checked = true;
          });
        });

        ["consent_internal", "consent_publication", "consent_followup"].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.checked = Boolean(data.checkboxes[id]);
        });
      }

      syncConditionalInputs();
      if (Number.isInteger(data.step) && data.step > 0 && data.step < CONFIG.totalSteps) {
        state.currentStep = data.step;
        state.maxVisitedStep = data.step;
        state.isDirty = true;
      }
    } catch {
      // Jika draft rusak, abaikan
    }
  }

  function clearDraftSession() {
    try {
      sessionStorage.removeItem(CONFIG.sessionKey);
    } catch {
      // Abaikan
    }
  }

  /* ==================== SUBMIT FLOW ==================== */
  async function handleFormSubmit(event) {
    event.preventDefault();
    if (state.isSubmitting) return;

    // Validasi seluruh langkah untuk memastikan tidak ada yang terlewat
    for (let i = 0; i < CONFIG.totalSteps; i += 1) {
      if (!validateStep(i)) {
        renderStep(i);
        return;
      }
    }

    const payload = collectPayload();
    const backend = window.AokiraSupabase;

    if (!backend || typeof backend.isConfigured !== "function" || !backend.isConfigured()) {
      showToast(
        "Koneksi Supabase belum dikonfigurasi. Lanjutkan ke PROMPT 4 — SUPABASE untuk mengaktifkan penyimpanan & upload karya.",
        "warning",
        5200
      );
      return;
    }

    state.isSubmitting = true;
    dom.submitSurveyBtn.disabled = true;
    dom.submitSurveyBtn.querySelector(".btn-spinner").hidden = false;
    setLoading(true, "Mengunggah karya & menyimpan survei...", "Mohon tunggu, jangan tutup halaman ini.");

    try {
      const result = await backend.submitSurvey(payload, state.selectedFile);

      state.hasSubmitted = true;
      state.isDirty = false;
      clearDraftSession();

      // Update halaman sukses secara jujur sesuai respons backend
      dom.successSurveyStatus.textContent = "Berhasil dikirim";
      dom.successParticipantName.textContent = payload.participant_name;
      dom.successEmail.textContent = payload.email;
      dom.successCertNumber.textContent = result.certificateNumber || "Menunggu penerbitan";

      if (result.certificateEmailSent === true) {
        dom.successCertStatus.textContent = "Terkirim ke email";
        dom.successCertStatus.className = "status-ok";
        dom.successCertNote.textContent =
          "Sertifikat kontribusi PDF telah dikonfirmasi terkirim oleh layanan email ke alamat email aktif Anda.";
      } else if (result.certificateStatusMessage) {
        dom.successCertStatus.textContent = "Menunggu pemrosesan";
        dom.successCertStatus.className = "status-pending";
        dom.successCertNote.textContent = result.certificateStatusMessage;
      } else {
        dom.successCertStatus.textContent = "Menunggu pemrosesan";
        dom.successCertStatus.className = "status-pending";
        dom.successCertNote.textContent =
          "Data survei dan karya Anda sudah tersimpan dengan aman. Sertifikat kontribusi akan dikirim ke email setelah diproses oleh penyelenggara / Edge Function.";
      }

      showView("success");
      showToast("Terima kasih! Survei Anda berhasil dikirim.", "success", 4000);
    } catch (error) {
      console.error("[Survey Submit Error]", error);
      const message =
        error?.message ||
        "Gagal mengirim survei. Periksa koneksi internet Anda lalu coba lagi.";
      showToast(message, "error", 5200);
    } finally {
      state.isSubmitting = false;
      dom.submitSurveyBtn.disabled = false;
      dom.submitSurveyBtn.querySelector(".btn-spinner").hidden = true;
      setLoading(false);
    }
  }

  /* ==================== MICRO-INTERACTIONS ==================== */
  function attachRippleEffect() {
    document.addEventListener("click", (event) => {
      const btn = event.target.closest(".btn");
      if (!btn || btn.disabled) return;

      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const ripple = document.createElement("span");
      ripple.className = "btn-ripple";
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
      btn.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 580);
    });
  }

  function attachScrollEffects() {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ticking = false;

    const updateScroll = () => {
      const y = window.scrollY || 0;
      dom.header?.classList.toggle("is-scrolled", y > 8);
      if (!prefersReduced) {
        document.documentElement.style.setProperty("--scroll-y", `${Math.min(y, 600)}px`);
      }
      ticking = false;
    };

    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          window.requestAnimationFrame(updateScroll);
          ticking = true;
        }
      },
      { passive: true }
    );
  }

  /* ==================== EVENT BINDINGS ==================== */
  function bindEvents() {
    dom.startSurveyBtn?.addEventListener("click", () => showView("notice"));
    dom.noticeBackBtn?.addEventListener("click", () => showView("landing"));
    dom.noticeContinueBtn?.addEventListener("click", () => {
      showView("survey");
      renderStep(state.currentStep);
    });

    dom.brandHomeBtn?.addEventListener("click", () => {
      if (state.currentView === "survey" && state.isDirty && !state.hasSubmitted) {
        const leave = window.confirm("Survei belum selesai. Kembali ke halaman awal? Jawaban sementara tetap tersimpan selama tab ini belum ditutup.");
        if (!leave) return;
      }
      showView("landing");
    });

    dom.backToHomeBtn?.addEventListener("click", () => {
      dom.form.reset();
      resetArtworkUpload();
      state.currentStep = 0;
      state.maxVisitedStep = 0;
      state.hasSubmitted = false;
      state.isDirty = false;
      syncConditionalInputs();
      showView("landing");
    });

    dom.prevStepBtn?.addEventListener("click", () => {
      if (state.currentStep === 0) {
        showView("notice");
      } else {
        renderStep(state.currentStep - 1);
      }
    });

    dom.nextStepBtn?.addEventListener("click", () => {
      if (validateStep(state.currentStep)) {
        renderStep(state.currentStep + 1);
      }
    });

    dom.stepPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        const targetStep = Number(pill.dataset.step);
        if (targetStep <= state.currentStep) {
          renderStep(targetStep);
        } else if (targetStep <= state.maxVisitedStep && validateStep(state.currentStep)) {
          renderStep(targetStep);
        } else {
          showToast("Selesaikan bagian saat ini terlebih dahulu dengan menekan Next.", "warning");
        }
      });
    });

    // Conditional toggles & draft autosave
    dom.form?.addEventListener("input", () => {
      state.isDirty = true;
      saveDraftToSession();
    });

    dom.form?.addEventListener("change", (event) => {
      state.isDirty = true;
      syncConditionalInputs();
      const group = event.target.closest(".field-group");
      if (group?.dataset.field) {
        setFieldError(group.dataset.field, "");
      }
      saveDraftToSession();
    });

    // Artwork upload events
    dom.uploadInput?.addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      handleArtworkFile(file);
    });

    dom.replaceArtworkBtn?.addEventListener("click", () => {
      dom.uploadInput.click();
    });

    dom.removeArtworkBtn?.addEventListener("click", () => {
      resetArtworkUpload();
      showToast("Gambar dihapus. Silakan pilih karya lain.", "info", 2200);
    });

    ["dragenter", "dragover"].forEach((evtName) => {
      dom.uploadZone?.addEventListener(evtName, (e) => {
        e.preventDefault();
        dom.uploadZone.classList.add("is-dragover");
      });
    });

    ["dragleave", "drop"].forEach((evtName) => {
      dom.uploadZone?.addEventListener(evtName, (e) => {
        e.preventDefault();
        dom.uploadZone.classList.remove("is-dragover");
        if (evtName === "drop") {
          const droppedFile = e.dataTransfer?.files?.[0];
          handleArtworkFile(droppedFile);
        }
      });
    });

    dom.form?.addEventListener("submit", handleFormSubmit);

    // Peringatan keluar saat survei belum selesai
    window.addEventListener("beforeunload", (event) => {
      if (state.isDirty && !state.hasSubmitted) {
        event.preventDefault();
        event.returnValue = "";
      }
    });
  }

  /* ==================== INIT ==================== */
  function init() {
    if (dom.maxFileSizeLabel) {
      dom.maxFileSizeLabel.textContent = formatFileSize(CONFIG.maxFileSizeBytes);
    }
    restoreDraftFromSession();
    syncConditionalInputs();
    attachRippleEffect();
    attachScrollEffects();
    bindEvents();
  }

  init();
})();
