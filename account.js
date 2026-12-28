(function () {
  const SUPABASE_URL = "https://vdztmtrutazzldislrgl.supabase.co";
  const SUPABASE_KEY = "sb_publishable_xy5T3jpZjDLlcVV6pDyuPw_4_0GVPFg";
  const SESSION_KEY = "clickxmedia_supabase_session";

  try {
    localStorage.removeItem("clickxmedia_local_demo_data");
  } catch (error) {
    console.warn("Could not clear obsolete local sample data.", error);
  }

  function readSession() {
    try {
      const session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (session && session.demo) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return session && session.access_token ? session : null;
    } catch (error) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
  }

  function saveSession(session) {
    if (session && session.access_token) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  }

  async function refreshSession(session) {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    const result = await response.json();
    if (!response.ok) {
      localStorage.removeItem(SESSION_KEY);
      throw new Error(result.msg || result.message || "Your session expired. Please sign in again.");
    }
    saveSession(result);
    return result;
  }

  async function currentSession() {
    let session = readSession();
    if (!session) return null;
    if (
      session.expires_at &&
      session.expires_at < Math.floor(Date.now() / 1000) + 60 &&
      session.refresh_token
    ) {
      session = await refreshSession(session);
    }
    return session;
  }

  async function api(path, options) {
    const session = await currentSession();
    if (!session) throw new Error("Please sign in to continue.");

    const settings = options || {};
    const headers = Object.assign(
      {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json"
      },
      settings.headers || {}
    );
    const response = await fetch(`${SUPABASE_URL}${path}`, Object.assign({}, settings, { headers }));
    const body = await response.text();
    let result = null;
    if (body) {
      try {
        result = JSON.parse(body);
      } catch (error) {
        result = body;
      }
    }
    if (!response.ok) {
      const detail = result && (result.message || result.msg || result.error_description);
      throw new Error(detail || `Request failed (${response.status}).`);
    }
    return result;
  }

  async function authRequest(path, payload) {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.msg || result.message || result.error_description || "Authentication failed.");
    }
    return result;
  }

  function signIn(email, password) {
    return authRequest("token?grant_type=password", { email, password });
  }

  function isAdmin(session) {
    return Boolean(
      session &&
      session.user &&
      session.user.app_metadata &&
      session.user.app_metadata.role === "admin"
    );
  }

  async function signOut() {
    const session = await currentSession();
    if (session) {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${session.access_token}`
        }
      });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
    }
    localStorage.removeItem(SESSION_KEY);
  }

  window.ClickXmediaAccount = {
    storageUrl: path => SUPABASE_URL + "/storage/v1" + path,
    api,
    currentSession,
    isAdmin,
    saveSession,
    signIn,
    signOut
  };

  if (document.body.dataset.page !== "account") return;

  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const statusBox = document.getElementById("account-status");
  const loginTab = document.getElementById("login-tab");
  const registerTab = document.getElementById("register-tab");
  const loginPanel = document.getElementById("login-panel");
  const registerPanel = document.getElementById("register-panel");

  function showMessage(message, type) {
    statusBox.textContent = "";
    const alert = document.createElement("div");
    alert.className = `alert ${type === "success" ? "alert-success" : "alert-error"}`;
    alert.setAttribute("role", type === "success" ? "status" : "alert");
    alert.textContent = message;
    statusBox.appendChild(alert);
  }

  function redirectForSession(session) {
    window.location.href = isAdmin(session) ? "admin.html" : (new URLSearchParams(location.search).get("next")==="checkout"?"checkout.html":"portal.html");
  }

  currentSession().then((session) => {
    if (session) redirectForSession(session);
  }).catch((error) => showMessage(error.message, "error"));

  loginTab.addEventListener("click", () => {
    loginPanel.hidden = false;
    registerPanel.hidden = true;
    loginTab.classList.add("btn-primary");
    registerTab.classList.remove("btn-primary");
    statusBox.textContent = "";
  });

  registerTab.addEventListener("click", () => {
    loginPanel.hidden = true;
    registerPanel.hidden = false;
    registerTab.classList.add("btn-primary");
    loginTab.classList.remove("btn-primary");
    statusBox.textContent = "";
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    statusBox.textContent = "";
    try {
      const session = await signIn(
        document.getElementById("login-email").value.trim(),
        document.getElementById("login-password").value
      );
      saveSession(session);
      redirectForSession(session);
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = registerForm.querySelector('button[type="submit"]');
    const password = document.getElementById("register-password").value;
    const confirmPassword = document.getElementById("register-confirm-password").value;
    if (password !== confirmPassword) {
      showMessage("Passwords do not match. Please re-enter them.", "error");
      return;
    }
    button.disabled = true;
    statusBox.textContent = "";
    try {
      const session = await authRequest("signup", {
        email: document.getElementById("register-email").value.trim(),
        password,
        data: {
          full_name: document.getElementById("register-name").value.trim()
        }
      });
      if (session.access_token) {
        if (window.launchPartyPopper) window.launchPartyPopper();
        saveSession(session);
        redirectForSession(session);
      } else {
        if (window.launchPartyPopper) window.launchPartyPopper();
        showMessage("Account created. Check your email to confirm the address, then sign in.", "success");
        loginTab.click();
      }
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      button.disabled = false;
    }
  });
})();

(function () {
  window.launchPartyPopper = function launchPartyPopper() {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.style.position = "fixed";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = "99999";
    document.body.appendChild(canvas);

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
      particles.forEach((particle) => {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vy += 0.38;
        particle.rotation += particle.vr;
        ctx.save();
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        ctx.fillStyle = particle.color;
        ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.6);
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
