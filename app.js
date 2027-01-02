(function () {
  const SUPABASE_URL = "https://vdztmtrutazzldislrgl.supabase.co";
  const SUPABASE_KEY = "sb_publishable_xy5T3jpZjDLlcVV6pDyuPw_4_0GVPFg";

  // Mobile navigation toggle
  const mobileToggle = document.getElementById("mobile-nav-toggle");
  const mainNav = document.getElementById("main-nav");

  if (mobileToggle && mainNav) {
    mobileToggle.addEventListener("click", () => {
      const isOpen = mainNav.classList.toggle("open");
      mobileToggle.setAttribute("aria-expanded", String(isOpen));
    });
  }

  // 3D Scroll Expand Media Hero Effect
  const expandHero = document.getElementById("scroll-expand-hero");
  if (expandHero && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const siteHeader = document.querySelector(".site-header");
    const bgEl = document.getElementById("scroll-expand-bg");
    const mediaEl = document.getElementById("scroll-expand-media");
    const overlayEl = document.getElementById("scroll-expand-media-overlay");
    const titleLeft = document.getElementById("scroll-title-left");
    const titleRight = document.getElementById("scroll-title-right");
    const hintEl = document.getElementById("scroll-expand-hint");

    let scrollProgress = 0;
    let mediaFullyExpanded = false;
    let touchStartY = 0;
    let previousScrollY = window.scrollY;

    function applyExpandStyles() {
      const isMobile = window.innerWidth < 768;
      const mediaWidth = 300 + scrollProgress * (isMobile ? 650 : 1250);
      const mediaHeight = 400 + scrollProgress * (isMobile ? 200 : 400);
      const textTranslateX = scrollProgress * (isMobile ? 180 : 150);

      if (bgEl) bgEl.style.opacity = String(1 - scrollProgress);
      if (mediaEl) {
        mediaEl.style.width = `${mediaWidth}px`;
        mediaEl.style.height = `${mediaHeight}px`;
      }
      if (overlayEl) overlayEl.style.opacity = String(0.7 - scrollProgress * 0.3);
      if (titleLeft) titleLeft.style.transform = `translateX(-${textTranslateX}vw)`;
      if (titleRight) titleRight.style.transform = `translateX(${textTranslateX}vw)`;
      if (hintEl) {
        hintEl.style.transform = `translateX(${textTranslateX}vw)`;
        hintEl.style.opacity = String(Math.max(0, 1 - scrollProgress * 2));
      }
    }

    function updateProgress(delta) {
      scrollProgress = Math.min(Math.max(scrollProgress + delta, 0), 1);
      applyExpandStyles();
      if (scrollProgress >= 1) {
        mediaFullyExpanded = true;
      }
    }

    window.addEventListener(
      "wheel",
      (e) => {
        if (mediaFullyExpanded && e.deltaY < 0 && window.scrollY <= 5) {
          mediaFullyExpanded = false;
          if (siteHeader) siteHeader.classList.remove("is-glass");
          e.preventDefault();
        } else if (!mediaFullyExpanded) {
          e.preventDefault();
          updateProgress(e.deltaY * 0.0009);
        }
      },
      { passive: false }
    );

    window.addEventListener(
      "touchstart",
      (e) => {
        touchStartY = e.touches[0].clientY;
      },
      { passive: false }
    );

    window.addEventListener(
      "touchmove",
      (e) => {
        if (!touchStartY) return;
        const touchY = e.touches[0].clientY;
        const deltaY = touchStartY - touchY;

        if (mediaFullyExpanded && deltaY < -20 && window.scrollY <= 5) {
          mediaFullyExpanded = false;
          if (siteHeader) siteHeader.classList.remove("is-glass");
          e.preventDefault();
        } else if (!mediaFullyExpanded) {
          e.preventDefault();
          const factor = deltaY < 0 ? 0.008 : 0.005;
          updateProgress(deltaY * factor);
          touchStartY = touchY;
        }
      },
      { passive: false }
    );

    window.addEventListener("touchend", () => {
      touchStartY = 0;
    });

    window.addEventListener("scroll", () => {
      const currentScrollY = window.scrollY;
      if (!mediaFullyExpanded) {
        if (siteHeader) siteHeader.classList.remove("is-glass");
        if (currentScrollY > 5) window.scrollTo(0, 0);
        previousScrollY = 0;
        return;
      }

      if (currentScrollY <= 5) {
        if (siteHeader) siteHeader.classList.remove("is-glass");
      } else if (currentScrollY < previousScrollY) {
        if (siteHeader) siteHeader.classList.add("is-glass");
      } else if (currentScrollY > previousScrollY && siteHeader) {
        siteHeader.classList.remove("is-glass");
      }
      previousScrollY = currentScrollY;
    });

    window.addEventListener("resize", applyExpandStyles);
    applyExpandStyles();
  }

  // 3D Scroll Reveal Animation
  const revealItems = document.querySelectorAll(".reveal-3d");
  if (revealItems.length > 0) {
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
      );
      revealItems.forEach((el) => observer.observe(el));
    } else {
      revealItems.forEach((el) => el.classList.add("is-visible"));
    }
  }

  const CONTACT_RETRY_KEY = "cxContactRetryV2";
  let contactRetry = null;

  function contactRequestId() {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  // Keep the same UUID for an unchanged enquiry if the first response is lost.
  // Persist only an opaque request ID and digest, never form contents, in this tab.
  async function contactSubmissionId(payload) {
    const serialized = JSON.stringify(payload);
    let signature = null;
    if (window.crypto?.subtle && typeof TextEncoder !== "undefined") {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized));
      signature = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    }
    if (contactRetry?.serialized === serialized) return contactRetry.id;
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(CONTACT_RETRY_KEY) || "null"); } catch { /* optional storage */ }
    const reusable = signature && saved?.signature === signature &&
      Date.now() - saved.at < 24 * 60 * 60 * 1000 &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.id);
    const id = reusable ? saved.id : contactRequestId();
    contactRetry = { serialized, id };
    if (signature) {
      try { sessionStorage.setItem(CONTACT_RETRY_KEY, JSON.stringify({ signature, id, at: Date.now() })); } catch { /* optional storage */ }
    }
    return id;
  }

  function clearContactRetry() {
    contactRetry = null;
    try { sessionStorage.removeItem(CONTACT_RETRY_KEY); } catch { /* optional storage */ }
  }

  async function insertSupabaseSubmission(payload, submissionId, websiteExtra) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_contact_enquiry`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ submission_id: submissionId, payload, website_extra: websiteExtra }),
        signal: controller.signal
      });
      if (!response.ok) {
        const error = new Error(`Supabase insert failed: ${response.status}`);
        error.httpStatus = response.status;
        throw error;
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  // Contact Form Handling
  const contactForm = document.getElementById("contact-form");
  if (contactForm) {
    const statusBox = document.getElementById("form-status");
    const requestedServices = new Set(
      new URLSearchParams(window.location.search).getAll("service")
    );

    contactForm
      .querySelectorAll('input[name="services"][data-service-id]')
      .forEach((input) => {
        input.checked = requestedServices.has(input.dataset.serviceId);
      });

    const textFields = [
      { id: "name", label: "Name", max: 120 },
      { id: "businessName", label: "Brand / Business name", max: 180 },
      { id: "email", label: "Email", max: 254 },
      { id: "phone", label: "Phone number", max: 32 },
      { id: "message", label: "Message", max: 4000 }
    ];

    function clearErrors() {
      textFields.forEach(({ id }) => {
        const input = document.getElementById(id);
        const errorEl = document.getElementById(`${id}-error`);
        if (input) input.classList.remove("input-invalid");
        if (errorEl) errorEl.textContent = "";
      });
      const servicesError = document.getElementById("services-error");
      if (servicesError) servicesError.textContent = "";
    }

    function setFieldError(id, message) {
      const input = document.getElementById(id);
      const errorEl = document.getElementById(`${id}-error`);
      if (input) input.classList.add("input-invalid");
      if (errorEl) errorEl.textContent = message;
    }

    let contactSending = false;
    let contactSaved = false;
    contactForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (contactSending || contactSaved) return;
      clearErrors();
      if (statusBox) {
        statusBox.innerHTML = "";
      }

      let hasError = false;
      const values = {};

      textFields.forEach(({ id, label, max }) => {
        const input = document.getElementById(id);
        const val = input ? input.value.trim() : "";
        values[id] = val;

        if (!val) {
          setFieldError(id, `${label} is required.`);
          hasError = true;
        } else if (val.length > max) {
          setFieldError(id, `${label} must be ${max} characters or fewer.`);
          hasError = true;
        } else if ((id === "name" || id === "businessName") && /[\x00-\x1f\x7f]/.test(val)) {
          setFieldError(id, `Please enter a valid ${label.toLowerCase()}.`);
          hasError = true;
        }
      });

      if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
        setFieldError("email", "Please enter a valid email address.");
        hasError = true;
      }

      const phoneDigits = values.phone.replace(/\D/g, "").length;
      if (values.phone && (!/^\+?[0-9(). \t-]+$/.test(values.phone) || phoneDigits < 7 || phoneDigits > 15)) {
        setFieldError("phone", "Please enter a valid phone number.");
        hasError = true;
      }

      const selectedServices = Array.from(
        contactForm.querySelectorAll('input[name="services"]:checked')
      ).map((cb) => cb.value);

      if (selectedServices.length === 0) {
        const servicesError = document.getElementById("services-error");
        if (servicesError) {
          servicesError.textContent = "Please select at least one service of interest.";
        }
        hasError = true;
      }

      if (hasError) {
        if (statusBox) {
          statusBox.innerHTML =
            '<div class="alert alert-error" role="alert">Please complete all required fields and select at least one service before submitting.</div>';
        }
        return;
      }

      const submitBtn = contactForm.querySelector('button[type="submit"]');
      const payload = {
        name: values.name,
        business_name: values.businessName,
        email: values.email,
        phone: values.phone,
        services: selectedServices,
        message: values.message,
        online_selling_status: document.getElementById("cxmStoreStatus")?.value.trim() || null,
        business_type: document.getElementById("cxmBusinessType")?.value.trim() || null,
        store_url: document.getElementById("cxmStoreUrl")?.value.trim() || null
      };
      const websiteExtra = document.getElementById("cxmWebsiteExtra")?.value || "";
      contactSending = true;
      if (submitBtn) submitBtn.disabled = true;
      if (statusBox) {
        statusBox.innerHTML = '<div class="alert" role="status">Sending your enquiry…</div>';
      }

      // Only the database request determines success. Analytics and animation
      // must never report a failed enquiry after the database has accepted it.
      try {
        const submissionId = await contactSubmissionId(payload);
        await insertSupabaseSubmission(payload, submissionId, websiteExtra);
      } catch (error) {
        console.error("Contact form submission could not be confirmed.", error);
        if (statusBox) {
          const notice = document.createElement("div");
          notice.className = "alert alert-error";
          notice.setAttribute("role", "alert");
          notice.textContent = error.httpStatus === 429
            ? "You've sent several enquiries recently. Please wait before trying again."
            : error.httpStatus === 400
              ? "Please check your details and try again."
              : "We could not confirm your enquiry was received. Please try again; unchanged details will not create a duplicate.";
          statusBox.replaceChildren(notice);
        }
        contactSending = false;
        if (submitBtn) submitBtn.disabled = false;
        return;
      }

      contactSaved = true;
      contactSending = false;
      clearContactRetry();
      if (statusBox) {
        statusBox.innerHTML = '<div class="alert alert-success" role="status"><strong>Thank you!</strong> Your inquiry has been sent. We will be in touch soon.</div>';
      }
      try { contactForm.reset(); } catch (error) { console.warn("Contact form reset unavailable", error); }
      try {
        if (typeof fbq === "function") Promise.resolve(fbq("track", "Lead")).catch(error => console.warn("Lead tracking unavailable", error));
      } catch (error) { console.warn("Lead tracking unavailable", error); }

      // A saved enquiry stays saved even if the browser cannot show a popup or FX.
      let popup;
      try {
        popup = document.createElement("dialog");
        popup.setAttribute("aria-labelledby", "contact-success-title");
        popup.style.cssText = "box-sizing:border-box;width:min(440px, calc(100% - 32px));border:0;border-radius:16px;padding:32px;box-shadow:0 16px 48px #0004;text-align:center;font:inherit;color:#17172a;background:white";
        popup.innerHTML = '<h2 id="contact-success-title">Thank you!</h2><p>Your inquiry has been sent. We will be in touch soon.</p><button type="button" style="background:#4c59d9;color:white;border:0;border-radius:8px;padding:10px 28px;cursor:pointer;font:inherit">OK</button>';
        document.body.appendChild(popup);
        popup.addEventListener("cancel", (event) => event.preventDefault());
        popup.querySelector("button").addEventListener("click", () => window.location.assign("/"));
        if (typeof popup.showModal === "function") {
          popup.showModal();
        } else {
          window.alert("Thank you! Your inquiry has been sent. We will be in touch soon.");
          window.location.assign("/");
          return;
        }
      } catch (error) {
        console.warn("Contact success popup unavailable", error);
        popup?.remove();
        if (statusBox) {
          const home = document.createElement("a");
          home.href = "/";
          home.className = "block mt-2 underline text-light-primary";
          home.textContent = "Return to homepage";
          statusBox.appendChild(home);
        }
        return;
      }
      popup.style.overflow = "visible";
      if (typeof window.launchPartyPopper === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        try { window.launchPartyPopper(popup); } catch (error) { console.warn("Party effect unavailable", error); }
      }
    });
  }

})();

(function () {
  if (window.launchPartyPopper) return;
  window.launchPartyPopper = function launchPartyPopper(container) {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.style.position = "fixed";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = "99999";
    (container || document.body).appendChild(canvas);

    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ["#38bdf8", "#10b981", "#f59e0b", "#ef4444", "#a855f7", "#ec4899"];
    const particles = Array.from({ length: 90 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.65,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 14 - 6,
      size: Math.random() * 7 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.25
    }));

    let frame = 0;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.38;
        p.rotation += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      frame += 1;
      if (frame < 110) {
        requestAnimationFrame(tick);
      } else {
        canvas.remove();
      }
    }
    requestAnimationFrame(tick);
  };
})();
