(function () {
  const account = window.ClickXmediaAccount;
  const statusBox = document.getElementById("portal-status");

  const sheetsList = document.getElementById("sheets-list");
  const requestsList = document.getElementById("requests-list");
  const chatList = document.getElementById("chat-list");
  let session;
  let payment, latestReceipt, legacyReceipt;

  function showMessage(message, type) {
    statusBox.textContent = "";
    const alert = document.createElement("div");
    alert.className = `alert ${type === "success" ? "alert-success" : type === "warning" ? "alert-warning" : "alert-error"}`;
    alert.setAttribute("role", type === "success" ? "status" : "alert");
    alert.textContent = message;
    statusBox.appendChild(alert);
    return alert;
  }

  function showPaymentSuccess(message) {
    const alert = showMessage(message, "success");
    alert.classList.add("payment-save-success");
    const check = element("span", "payment-save-check", "✓");
    check.setAttribute("aria-hidden", "true");
    alert.prepend(check);
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setText(id, value) {
    const target = document.getElementById(id);
    if (target) target.textContent = value || "";
  }

  function statusLabel(status) {
    if (status === "confirmed") return "Verified";
    if (status === "rejected") return "Rejected";
    return "Verification pending";
  }

  function formatDate(value) {
    if (!value) return "Not available";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
  }

  function renderPayment(row) {
    const panel = document.getElementById("payment-summary");
    panel.textContent = "";
    if (!row) {
      panel.appendChild(element("p", "muted-copy", "No payment details have been submitted yet."));
      return;
    }

    const badge = element("span", `status-badge status-${row.status}`, statusLabel(row.status));
    
    const grid = element("dl", "details-grid");
    [
      ["Service", row.service_name],
      ["Amount", `${row.currency || ""} ${row.amount}`.trim()],
      ["Transaction reference", row.transaction_id],
      ["Payment date", formatDate(row.paid_at)],
      ["Verification", statusLabel(row.status)],
      ["Customer notes", row.customer_notes || "None"]
    ].forEach(([label, value]) => {
      const wrapper = element("div");
      wrapper.appendChild(element("dt", "", label));
      wrapper.appendChild(element("dd", "", value || "Not provided"));
      grid.appendChild(wrapper);
    });
    panel.appendChild(grid);
    const rejection = document.getElementById("payment-rejection");
    rejection.textContent = row.status === "rejected" && row.rejection_reason
      ? `Admin note: ${row.rejection_reason}`
      : "";
    document.getElementById("download-payment").disabled = false;
  }

  function safeCsv(value) {
    const text = String(value == null ? "" : value);
    const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  }

  function downloadPayment() {
    const payment=latestReceipt || legacyReceipt;
    if (!payment) return;
    const rows = [
      ["ClickXmedia payment details", ""],
      ["Customer", payment.full_name],
      ["Email", payment.email],
      ["Phone", payment.phone],
      ["Service", payment.service_name],
      ["Amount", `${payment.currency || ""} ${payment.amount}`.trim()],
      ["Payment date", payment.paid_at],
      ["Transaction reference", payment.transaction_id],
      ["Status", statusLabel(payment.status)],
      ["Verification date", payment.verified_at || statusLabel(payment.status)],
      ["Customer notes", payment.customer_notes || ""],
      ["Rejection reason", payment.status === "rejected" ? payment.rejection_reason || "" : ""]
    ];
    const csv = rows.map((row) => row.map(safeCsv).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "clickxmedia-payment-details.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function loadPayment() {
    const query = new URLSearchParams({
      select: "customer_id,full_name,email,phone,service_name,amount,currency,transaction_id,paid_at,customer_notes,status,rejection_reason,verified_at,created_at",
      customer_id: `eq.${session.user.id}`,
      limit: "1"
    });
    const rows = await account.api(`/rest/v1/portal_payments?${query}`);
    payment = rows[0] || null; legacyReceipt=payment;
    const metadata = session.user.user_metadata || {};
    setText("portal-name", payment && payment.full_name || metadata.full_name || "there");
    const status = payment ? statusLabel(payment.status) : "No payment submitted";
    setText("overview-status", status);
    renderPayment(payment);
    setText("latest",status);
    window.dispatchEvent(new CustomEvent("portal-ready",{detail:session}));
    const confirmed = payment && payment.status === "confirmed";
    document.getElementById("confirmed-content").hidden = !confirmed;
    document.getElementById("chat-locked").hidden = Boolean(confirmed);
    document.getElementById("chat-nav-link").hidden = !confirmed;
    document.getElementById("customer-chat").hidden = !confirmed;
    if (!confirmed) {
      sheetsList.replaceChildren(element("p", "muted-copy", "Assigned sheets become available after payment verification."));
      chatList.replaceChildren(element("p", "muted-copy", "Chat is available after payment verification."));
    }
  }

  async function loadSheets() {
    if (!payment || payment.status !== "confirmed") return;
    const query = new URLSearchParams({
      select: "id,title,description,url,created_at",
      customer_id: `eq.${session.user.id}`,
      order: "created_at.desc"
    });
    const sheets = await account.api(`/rest/v1/customer_sheets?${query}`);
    sheetsList.textContent = "";
    if (!sheets.length) {
      sheetsList.appendChild(element("p", "muted-copy", "No Google Sheets have been assigned yet."));
      return;
    }
    sheets.forEach((sheet) => {
      const card = element("article", "sheet-card");
      card.appendChild(element("h3", "", sheet.title));
      card.appendChild(element("p", "muted-copy", sheet.description || "Assigned payment document"));
      const actions = element("div", "inline-actions");
      const open = element("a", "btn btn-primary btn-sm", "Open Google Sheet");
      open.href = sheet.url;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      const copy = element("button", "btn btn-secondary btn-sm", "Copy link");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        await navigator.clipboard.writeText(sheet.url);
        showMessage("Google Sheet link copied.", "success");
      });
      actions.append(open, copy);
      card.appendChild(actions);
      sheetsList.appendChild(card);
    });
  }

  async function loadRequests() {
    const query = new URLSearchParams({
      select: "id,category,subject,description,status,created_at,updated_at",
      customer_id: `eq.${session.user.id}`,
      order: "created_at.desc",
      limit: "50"
    });
    const requests = await account.api(`/rest/v1/customer_requests?${query}`);
    requestsList.textContent = "";
    if (!requests.length) {
      requestsList.appendChild(element("p", "muted-copy", "You have not submitted any requests."));
      return;
    }
    const messages = await account.api(
      `/rest/v1/request_messages?${new URLSearchParams({
        select: "id,request_id,body,sender_id,created_at",
        request_id: `in.(${requests.map((request) => request.id).join(",")})`,
        is_internal: "eq.false",
        order: "created_at.asc"
      })}`
    );
    const messagesByRequest = new Map();
    messages.forEach((message) => {
      if (!messagesByRequest.has(message.request_id)) messagesByRequest.set(message.request_id, []);
      messagesByRequest.get(message.request_id).push(message);
    });
    for (const request of requests) {
      const card = element("article", "request-card");
      const header = element("div", "request-heading");
      header.append(element("h3", "", request.subject), element("span", "status-badge", request.status.replace(/_/g, " ")));
      card.append(header);
      card.appendChild(element("p", "muted-copy", `${request.category} · ${formatDate(request.created_at)}`));
      card.appendChild(element("p", "", request.description));
      (messagesByRequest.get(request.id) || []).forEach((message) => {
        const item = element("div", "thread-message");
        item.appendChild(element("strong", "", message.sender_id === session.user.id ? "You" : "ClickXmedia"));
        item.appendChild(element("p", "", message.body));
        item.appendChild(element("small", "", formatDate(message.created_at)));
        card.appendChild(item);
      });
      if (!["resolved", "closed"].includes(request.status)) {
        const form = element("form", "request-reply-form");
        form.dataset.requestId = request.id;
        const textarea = document.createElement("textarea");
        textarea.name = "body";
        textarea.required = true;
        textarea.maxLength = 4000;
        textarea.placeholder = "Add a message to this request";
        const button = element("button", "btn btn-secondary btn-sm", "Send follow-up");
        button.type = "submit";
        form.append(textarea, button);
        card.appendChild(form);
      }
      requestsList.appendChild(card);
    }
  }

  async function loadChat() {
    if (!payment || payment.status !== "confirmed") return;
    const query = new URLSearchParams({
      select: "id,sender_id,body,created_at",
      customer_id: `eq.${session.user.id}`,
      order: "created_at.desc",
      limit: "100"
    });
    const messages = await account.api(`/rest/v1/customer_messages?${query}`);
    messages.reverse();
    chatList.textContent = "";
    if (!messages.length) {
      chatList.appendChild(element("p", "muted-copy", "Send a message to start your conversation."));
      return;
    }
    messages.forEach((message) => {
      const item = element("div", `thread-message ${message.sender_id === session.user.id ? "thread-own" : ""}`);
      item.appendChild(element("strong", "", message.sender_id === session.user.id ? "You" : "ClickXmedia"));
      item.appendChild(element("p", "", message.body));
      item.appendChild(element("small", "", formatDate(message.created_at)));
      chatList.appendChild(item);
    });
    chatList.scrollTop = chatList.scrollHeight;
  }

  document.getElementById("download-payment").addEventListener("click", downloadPayment);

  document.getElementById("request-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await account.api("/rest/v1/customer_requests", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          customer_id: session.user.id,
          category: document.getElementById("request-category").value,
          subject: document.getElementById("request-subject").value.trim(),
          description: document.getElementById("request-description").value.trim(),
          preferred_contact: document.getElementById("request-contact").value,
          transaction_reference: document.getElementById("request-reference").value.trim() || null
        })
      });
      form.reset();
      showMessage("Your request has been submitted.", "success");
      await loadRequests();
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  requestsList.addEventListener("submit", async (event) => {
    const form = event.target.closest(".request-reply-form");
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector("button");
    const body = new FormData(form).get("body").toString().trim();
    if (!body) return;
    button.disabled = true;
    try {
      await account.api("/rest/v1/request_messages", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          request_id: form.dataset.requestId,
          sender_id: session.user.id,
          body,
          is_internal: false
        })
      });
      await loadRequests();
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("chat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button");
    const body = document.getElementById("chat-message").value.trim();
    if (!body) return;
    button.disabled = true;
    try {
      await account.api("/rest/v1/customer_messages", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          customer_id: session.user.id,
          sender_id: session.user.id,
          body
        })
      });
      form.reset();
      await loadChat();
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("portal-logout").addEventListener("click", async () => {
    try {
      await account.signOut();
      window.location.href = "account.html";
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  async function start() {
    session = await account.currentSession();
    if (!session) {
      window.location.href = "account.html";
      return;
    }
    if (account.isAdmin(session)) {
      window.location.href = "admin.html";
      return;
    }
    const user = await account.api("/auth/v1/user");
    session.user = user;
    const meta = user.user_metadata || {};
    setText("portal-email", user.email);
    if (meta.full_name) setText("portal-name", meta.full_name);
    await loadPayment();
    await Promise.all([loadRequests(), loadSheets(), loadChat()]);
  }

  window.addEventListener("cart-receipt",async e=>{
    latestReceipt=e.detail;
    renderPayment(latestReceipt);
    setText("latest",statusLabel(latestReceipt.status));
    if(payment?.status!=="confirmed")setText("overview-status",statusLabel(latestReceipt.status));
    if(latestReceipt.status==="confirmed" && payment?.status!=="confirmed"){
      await loadPayment();
      await Promise.all([loadSheets(),loadChat()]);
    }
  });
  window.addEventListener('focus', async()=>{
    if(!session || payment?.status==='confirmed') return
    try{
      const rows=await account.api('/rest/v1/portal_payments?select=status&customer_id=eq.'+session.user.id)
      if(rows[0]?.status==='confirmed'){
        payment=rows[0]
        const details=await account.api('/rest/v1/portal_payments?select=customer_id,full_name,email,phone,service_name,amount,currency,transaction_id,paid_at,customer_notes,status,rejection_reason,verified_at,created_at&customer_id=eq.'+session.user.id)
        payment=details[0]
        document.getElementById('confirmed-content').hidden=false
        document.getElementById('chat-locked').hidden=true
        document.getElementById('chat-nav-link').hidden=false
        document.getElementById('customer-chat').hidden=false
        await Promise.all([loadSheets(),loadChat()])
      }
    }catch(error){showMessage(error.message,'error')}
  })
  start().catch((error) => showMessage(error.message, "error"));
  window.setInterval(() => {
    if (payment && payment.status === "confirmed" && !document.hidden) {
      loadChat().catch((error) => showMessage(error.message, "error"));
    }
  }, 10000);
})();

