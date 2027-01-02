(function () {
  const account = window.ClickXmediaAccount;
  const statusBox = document.getElementById("admin-status");
  const customerList = document.getElementById("admin-customer-list");
  const requestList = document.getElementById("admin-request-list");
  const detailPanel = document.getElementById("customer-detail");
  const chatPanel = document.getElementById("admin-chat-panel");
  const loginSection = document.getElementById("admin-login-section");
  const dashboardContent = document.getElementById("admin-dashboard-content");
  const loginStatus = document.getElementById("admin-login-status");
  const loginForm = document.getElementById("admin-login-form");
  let session;
  let payments = [], legacyPayments = [];
  let requests = [];
  let selectedPayment = null;
  let selectedConversation = null;
  let detailVersion = 0;
  let activeTab = "pending";

  function node(tag, className, text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  }

  function showMessage(message, type) {
    statusBox.textContent = "";
    const alert = node("div", `alert ${type === "success" ? "alert-success" : type === "warning" ? "alert-warning" : "alert-error"}`, message);
    alert.setAttribute("role", type === "success" ? "status" : "alert");
    statusBox.appendChild(alert);
  }

  function showLoginMessage(message) {
    loginStatus.textContent = "";
    const alert = node("div", "alert alert-error", message);
    alert.setAttribute("role", "alert");
    loginStatus.appendChild(alert);
  }

  function showAdminLogin(message) {
    loginSection.hidden = false;
    dashboardContent.hidden = true;
    document.getElementById("admin-dashboard-link").hidden = true;
    document.getElementById("admin-refresh").hidden = true;
    document.getElementById("admin-signout").hidden = true;
    if (message) showLoginMessage(message);
  }

  async function showAdminDashboard(adminSession) {
    account.saveSession(adminSession);
    const user = await account.api("/auth/v1/user");
    adminSession.user = user;
    account.saveSession(adminSession);
    document.getElementById("admin-email").textContent = user.email;
    document.title = "Company Dashboard | ClickXmedia";
    loginSection.hidden = true;
    dashboardContent.hidden = false;
    updateCount();
    document.getElementById("admin-dashboard-link").hidden = false;
    document.getElementById("admin-refresh").hidden = false;
    document.getElementById("admin-signout").hidden = false;
    await loadData();
  }

  function formatDate(value) {
    if (!value) return "Not available";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  }

  function button(label, className, action, data) {
    const control = node("button", className, label);
    control.type = "button";
    Object.keys(data || {}).forEach((key) => { control.dataset[key] = data[key]; });
    if (action) control.addEventListener("click", action);
    return control;
  }

  const statusFilterBox=document.getElementById("request-filter-status");
  function highlightSummary(){
    document.querySelectorAll("[data-summary]").forEach(card=>card.setAttribute("aria-pressed",String(card.dataset.summary===activeTab && (activeTab!=="requests" || statusFilterBox.value==="active"))));
  }
  statusFilterBox.addEventListener("change",highlightSummary);
  highlightSummary();
  document.querySelectorAll("[data-summary]").forEach(card=>card.addEventListener("click",()=>{
    const tab=card.dataset.summary;
    if(tab==="requests"){
      const filtered=document.getElementById("request-search").value || document.getElementById("request-filter-category").value;
      document.getElementById("request-search").value="";
      document.getElementById("request-filter-category").value="";
      if(filtered || statusFilterBox.value!=="active"){
        statusFilterBox.value="active";
        renderRequests().catch(error=>showMessage(error.message,"error"));
      }
    }else{
      document.getElementById("customer-search").value="";
      detailPanel.hidden=chatPanel.hidden=true;
      detailVersion++;
    }
    setTab(tab);
    document.getElementById("customer-tabs").scrollIntoView({block:"nearest"});
  }));
  function setTab(tab) {
    activeTab = tab; highlightSummary();
    document.querySelectorAll("[data-admin-tab]").forEach((tabButton) => {
      tabButton.classList.toggle("btn-primary", tabButton.dataset.adminTab === tab);
      tabButton.classList.toggle("btn-secondary", tabButton.dataset.adminTab !== tab);
      tabButton.setAttribute("aria-selected", String(tabButton.dataset.adminTab === tab));
    });
    document.getElementById("admin-request-section").hidden = tab !== "requests";
    document.getElementById("admin-customer-section").hidden = tab === "requests";
    renderCustomers();
  }

  function renderStats() {
    document.getElementById("count-all").textContent = String(payments.length);
    document.getElementById("count-pending").textContent = String(legacyPayments.filter((row) => row.status === "pending").length);
    document.getElementById("count-confirmed").textContent = String(payments.filter((row) => row.status === "confirmed").length);
    const openRequestsCount = requests.filter((row) => !["resolved", "closed"].includes(row.status)).length;
    document.getElementById("count-open-requests").textContent = String(openRequestsCount);
    const requestsDot = document.getElementById("requests-alert-dot");
    if (requestsDot) {
      requestsDot.hidden = !requests.some(isNew);
    }
  }

  function createCustomerCard(payment) {
    const card = node("details", "admin-customer-card");
    card.name="customers";
    const summary=node("summary","contact-summary");
    summary.append(node("span","",payment.full_name),node("span","",payment.phone),node("span","","Open"));
    card.ontoggle=()=>summary.lastChild.textContent=card.open?"Close":"Open";
    card.append(summary);
    const header = node("div", "request-heading");
    header.append(node("h3", "", payment.full_name), node("span", `status-badge status-${payment.status}`, payment.status));
    card.append(header);
    card.append(node("p", "muted-copy", `${payment.email} · ${payment.phone}`));
    card.append(node("p", "", `${payment.service_name} · ${payment.currency} ${payment.amount}`));
    card.append(node("p", "muted-copy", `Reference: ${payment.transaction_id} · Paid: ${payment.paid_at}`));
    const actions = node("div", "inline-actions");
    actions.appendChild(button("View details", "btn btn-secondary btn-sm", () => openCustomer(payment.customer_id, payment.transaction_id)));
    if (["pending", "rejected"].includes(payment.status)) {
      actions.appendChild(button("Review legacy payment", "btn btn-primary btn-sm", async () => {
        try {
          await openCustomer(payment.customer_id, payment.transaction_id);
          if (selectedPayment?.customer_id === payment.customer_id &&
              selectedPayment?.transaction_id === payment.transaction_id && !detailPanel.hidden) {
            document.getElementById("legacy-bank-review")?.scrollIntoView({ block: "start" });
            document.getElementById("legacy-bank-reference")?.focus({ preventScroll: true });
          }
        } catch (error) {
          showMessage(error.message, "error");
        }
      }));
    }
    if (payment.status === "confirmed") {
      actions.appendChild(button("Open chat", "btn btn-primary btn-sm", () => {
        const panel = document.getElementById("admin-chat-panel");
        if (panel && !panel.hidden && selectedConversation?.customer_id === payment.customer_id) {
          panel.hidden = true;
          selectedConversation = null;
          return;
        }
        openConversation(payment);
      }));
    }
    card.appendChild(actions);
    return card;
  }

  function renderCustomers() {
    if (!customerList) return;
    customerList.textContent = "";
    const search = document.getElementById("customer-search").value.trim().toLowerCase();
    const source = ["pending","rejected"].includes(activeTab) ? legacyPayments : payments;
    const rows = source.filter((payment) => {
      const stateMatch = activeTab === "all" ||
        (activeTab === "pending" && payment.status === "pending") ||
        (activeTab === "confirmed" && payment.status === "confirmed") ||
        (activeTab === "rejected" && payment.status === "rejected");
      const searchMatch = !search ||
        [payment.full_name, payment.email, payment.phone, payment.transaction_id]
          .some((value) => String(value || "").toLowerCase().includes(search));
      return stateMatch && searchMatch;
    });
    if (!rows.length) {
      customerList.appendChild(node("div", "empty-state", "No customers match this view."));
      return;
    }
    rows.forEach((payment) => customerList.appendChild(createCustomerCard(payment)));
  }

  async function loadSheets(customerId, list) {
    const query = new URLSearchParams({
      select: "id,title,description,url",
      customer_id: `eq.${customerId}`,
      order: "created_at.desc"
    });
    const sheets = await account.api(`/rest/v1/customer_sheets?${query}`);
    list.textContent = "";
    if (!sheets.length) list.appendChild(node("p", "muted-copy", "No Sheets assigned."));
    sheets.forEach((sheet) => {
      const row = node("div", "assigned-sheet");
      const info = node("div");
      info.append(node("strong", "", sheet.title), node("a", "sheet-url", sheet.url));
      info.lastChild.href = sheet.url;
      info.lastChild.target = "_blank";
      info.lastChild.rel = "noopener noreferrer";
      row.append(info, button("Remove", "btn btn-secondary btn-sm", async () => {
        try {
          await account.api(`/rest/v1/customer_sheets?id=eq.${encodeURIComponent(sheet.id)}`, {
            method: "DELETE",
            headers: { Prefer: "return=minimal" }
          });
          showMessage("Google Sheet assignment removed.", "success");
          await loadSheets(customerId, list);
        } catch (error) {
          showMessage(error.message, "error");
        }
      }));
      list.appendChild(row);
    });
  }

  function formatEmail(payment, sheets) {
    const sheetLinks = sheets.length
      ? sheets.map((sheet) => `${sheet.title}: ${sheet.url}`).join("\n")
      : "No Google Sheets have been assigned yet.";
    const subject = `Payment Confirmed - ${payment.service_name}`;
    const body = [
      `To: ${payment.email}`,
      "",
      `Dear ${payment.full_name},`,
      "",
      `We have successfully verified your payment for ${payment.service_name}.`,
      "",
      "Payment details:",
      `- Amount: ${payment.currency} ${payment.amount}`,
      `- Transaction/Payment Reference: ${payment.transaction_id}`,
      `- Verification Date: ${formatDate(payment.verified_at)}`,
      "",
      "Your account has been confirmed. Log in to your ClickXmedia account to view your payment details, access assigned Google Sheets, raise support requests, and chat with our admin team.",
      "",
      "Google Sheet link(s):",
      sheetLinks,
      "",
      `Account: ${window.location.origin}/portal.html`,
      `Support: ${window.location.origin}/contact.html`,
      "",
      "Regards,",
      "ClickXmedia Team"
    ].join("\n");
    return `Subject: ${subject}\n\n${body}`;
  }

  async function copyPreview() {
    const preview = document.getElementById("email-preview");
    try {
      await navigator.clipboard.writeText(preview.value);
      showMessage("Email format copied. Paste it into your email app to send manually.", "success");
    } catch (error) {
      preview.focus();
      preview.select();
      showMessage("Clipboard access is unavailable. The email text is selected so you can copy it manually.", "warning");
    }
  }

  async function copyConfirmationEmail(payment, verifiedAt) {
    const sheets = await account.api(
      `/rest/v1/customer_sheets?${new URLSearchParams({
        select: "title,url",
        customer_id: `eq.${payment.customer_id}`
      })}`
    );
    const verifiedPayment = Object.assign({}, payment, {
      status: "confirmed",
      verified_at: verifiedAt
    });
    await navigator.clipboard.writeText(formatEmail(verifiedPayment, sheets));
  }

  async function reviewLegacyPayment(payment, approve, bankReference, creditedAmount, bankChecked, reason, feedback) {
    // The RPC locks the record, checks the original snapshot and validates bank
    // evidence independently of the browser. No direct legacy writes remain.
    const review = await account.api("/rest/v1/rpc/legacy_payment_review", {
      method: "POST",
      body: JSON.stringify({
        customer_id_in: payment.customer_id,
        expected_status: payment.status,
        expected_reference: payment.transaction_id,
        expected_updated_at: payment.updated_at,
        approve_in: approve,
        bank_ref_in: bankReference || null,
        credited_in: creditedAmount,
        bank_checked_in: bankChecked,
        reason_in: reason || null
      })
    });
    if (!review || review.status !== (approve ? "confirmed" : "rejected")) {
      throw new Error("The review response was unexpected. Refresh before reviewing again.");
    }

    let clipboardError = null;
    if (approve) {
      try {
        await copyConfirmationEmail(payment, review.verified_at);
      } catch (error) {
        clipboardError = error;
      }
    }

    // A failure to refresh or copy an email must not tell the admin that
    // a completed bank review failed, or invite a second approval.
    try {
      await loadData();
      if (selectedPayment?.customer_id === payment.customer_id &&
          selectedPayment?.transaction_id === payment.transaction_id && !detailPanel.hidden) {
        await openCustomer(payment.customer_id, payment.transaction_id);
      }
    } catch (error) {
      feedback.textContent = "Payment review saved. Refresh the dashboard before doing another review.";
      showMessage("Payment review saved, but the dashboard could not be refreshed: " + error.message, "warning");
      return;
    }

    if (!approve) {
      showMessage("Payment rejected. If the customer already transferred funds, reconcile the bank credit before requesting another payment.", "success");
    } else if (clipboardError) {
      showMessage("Payment verified, but the confirmation email could not be copied. Use the email preview in payment details.", "warning");
    } else {
      showMessage("Payment verified. The confirmation email format was copied to your clipboard; paste it into your email app to send manually.", "success");
    }
  }

  function legacyReviewPanel(payment) {
    const section = node("section", "card flex flex-col gap-3");
    section.id = "legacy-bank-review";
    section.setAttribute("aria-labelledby", "legacy-bank-review-title");
    const heading = node("h3", "font-headline text-title-lg", "Verify legacy bank credit");
    heading.id = "legacy-bank-review-title";
    section.append(
      heading,
      node("p", "muted-copy", "Open the company bank or UPI statement and match the actual credited transaction reference and amount. A customer screenshot alone is not proof of receipt."),
      node("p", "font-semibold", `Recorded payment: ${payment.currency} ${Number(payment.amount).toFixed(2)} · Reference: ${payment.transaction_id}`)
    );

    const approvalForm = node("form", "stitch-form flex flex-col gap-gutter-sm");
    const referenceGroup = node("div", "form-group");
    const referenceLabel = node("label", "", "Bank transaction reference / UTR");
    referenceLabel.htmlFor = "legacy-bank-reference";
    const bankReference = document.createElement("input");
    bankReference.id = "legacy-bank-reference";
    bankReference.type = "text";
    bankReference.required = true;
    bankReference.maxLength = 160;
    bankReference.autocomplete = "off";
    bankReference.placeholder = "Enter the reference from your bank statement";
    referenceGroup.append(referenceLabel, bankReference);

    const amountGroup = node("div", "form-group");
    const amountLabel = node("label", "", `Amount credited (${payment.currency})`);
    amountLabel.htmlFor = "legacy-credited-amount";
    const amount = document.createElement("input");
    amount.id = "legacy-credited-amount";
    amount.type = "number";
    amount.required = true;
    amount.min = "0.01";
    amount.step = "0.01";
    amount.inputMode = "decimal";
    amount.placeholder = "Enter the exact amount received";
    amountGroup.append(amountLabel, amount);

    const checkedLabel = node("label", "flex items-start gap-2");
    const checked = document.createElement("input");
    checked.id = "legacy-bank-checked";
    checked.type = "checkbox";
    checked.required = true;
    checkedLabel.append(checked, node("span", "", "I matched the bank account credit, reference and amount."));
    const approveButton = node("button", "btn btn-primary self-start", "Verify & copy email");
    approveButton.type = "submit";
    approvalForm.append(referenceGroup, amountGroup, checkedLabel, approveButton);

    const feedback = node("p", "muted-copy");
    feedback.setAttribute("role", "alert");
    const rejectionForm = node("form", "stitch-form flex flex-col gap-gutter-sm");
    const reasonGroup = node("div", "form-group");
    const reasonLabel = node("label", "", "Rejection reason");
    reasonLabel.htmlFor = "legacy-rejection-reason";
    const rejectReason = document.createElement("textarea");
    rejectReason.id = "legacy-rejection-reason";
    rejectReason.placeholder = "Required if rejecting this payment";
    rejectReason.maxLength = 1000;
    rejectReason.required = true;
    rejectReason.className = "rejection-input";
    reasonGroup.append(reasonLabel, rejectReason);
    const rejectButton = node("button", "btn btn-secondary self-start", "Reject payment");
    rejectButton.type = "submit";
    rejectionForm.append(reasonGroup, rejectButton);

    let reviewing = false;
    const setBusy = (busy) => {
      reviewing = busy;
      approveButton.disabled = rejectButton.disabled = busy;
    };
    async function runReview(approve) {
      if (reviewing) return;
      feedback.textContent = "";
      if (approve && (!checked.checked ||
          bankReference.value.trim().toUpperCase() !== String(payment.transaction_id).trim().toUpperCase() ||
          Number(amount.value) !== Number(payment.amount))) {
        feedback.textContent = "Bank reference and credited amount must match this payment exactly. Confirm that you checked the bank statement.";
        return;
      }
      const reason = rejectReason.value.trim();
      if (!approve && !reason) {
        feedback.textContent = "Enter a rejection reason before rejecting this payment.";
        rejectReason.focus();
        return;
      }
      setBusy(true);
      try {
        await reviewLegacyPayment(payment, approve, approve ? bankReference.value.trim() : null,
          approve ? Number(amount.value) : null, approve && checked.checked, approve ? null : reason, feedback);
        // Keep controls disabled after a successful review, even if a follow-up
        // refresh failed. The stale snapshot cannot be approved a second time.
      } catch (error) {
        feedback.textContent = error.message;
        setBusy(false);
      }
    }
    approvalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      runReview(true);
    });
    rejectionForm.addEventListener("submit", (event) => {
      event.preventDefault();
      runReview(false);
    });

    section.append(approvalForm, feedback, node("hr", ""), rejectionForm);
    return section;
  }

  async function openCustomer(customerId, reference) {
    selectedPayment = [...legacyPayments, ...payments].find(row => row.customer_id === customerId && row.transaction_id === reference);
    if (!selectedPayment) return;
    const version = ++detailVersion;
    detailPanel.textContent = "";
    detailPanel.hidden = false;
    chatPanel.hidden = true;
    const payment = selectedPayment;
    const heading = node("div", "section-heading-row");
    heading.append(node("div", "", ""));
    heading.firstChild.append(node("span", `status-badge status-${payment.status}`, payment.status), node("h2", "", payment.full_name));
    heading.appendChild(button("Close details", "btn btn-secondary btn-sm", () => { detailVersion++; detailPanel.hidden = true; }));
    detailPanel.appendChild(heading);
    const other = [...legacyPayments,...payments].find(row=>row.customer_id===customerId && row.transaction_id!==reference);
    if(other) detailPanel.appendChild(button("View "+other.status+" payment · "+other.transaction_id,"btn btn-secondary btn-sm",()=>openCustomer(customerId,other.transaction_id)));

    const fields = node("dl", "details-grid admin-details-grid");
    [
      ["Email", payment.email],
      ["Phone", payment.phone],
      ["Service", payment.service_name],
      ["Payment", `${payment.currency} ${payment.amount}`],
      ["Transaction reference", payment.transaction_id],
      ["Payment date", payment.paid_at],
      ["Verification date", payment.verified_at ? formatDate(payment.verified_at) : "Not verified"],
      ["Customer notes", payment.customer_notes || "None"],
      ["Rejection reason", payment.rejection_reason || "None"]
    ].forEach(([label, value]) => {
      const block = node("div");
      block.append(node("dt", "", label), node("dd", "", value || "Not provided"));
      fields.appendChild(block);
    });
    detailPanel.appendChild(fields);
    if (["pending", "rejected"].includes(payment.status)) {
      detailPanel.appendChild(legacyReviewPanel(payment));
    }

    const notesForm = node("form", "admin-note-form card");
    notesForm.appendChild(node("h3", "", "Private admin notes"));
    const notes = document.createElement("textarea");
    notes.id = "admin-private-notes";
    notes.rows = 3;
    notes.maxLength = 4000;
    notes.placeholder = "Visible to admins only";
    const notesQuery = new URLSearchParams({
      select: "notes",
      customer_id: `eq.${payment.customer_id}`,
      limit: "1"
    });
    const noteRows = await account.api(`/rest/v1/customer_payment_admin_notes?${notesQuery}`);
    if (version !== detailVersion) return;
    notes.value = noteRows[0] ? noteRows[0].notes : "";
    const saveNotes = node("button", "btn btn-secondary btn-sm", "Save private note");
    saveNotes.type = "submit";
    notesForm.append(notes, saveNotes);
    notesForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      saveNotes.disabled = true;
      try {
        await account.api("/rest/v1/customer_payment_admin_notes?on_conflict=customer_id", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ customer_id: payment.customer_id, notes: notes.value.trim() })
        });
        showMessage("Private admin note saved.", "success");
      } catch (error) {
        showMessage(error.message, "error");
      } finally {
        saveNotes.disabled = false;
      }
    });
    detailPanel.appendChild(notesForm);

    const sheetsSection = node("section", "card admin-sheets");
    sheetsSection.appendChild(node("h3", "", "Assigned Google Sheets"));
    const sheetList = node("div", "assigned-sheet-list");
    sheetsSection.appendChild(sheetList);
    const sheetForm = node("form", "admin-sheet-form");
    const title = document.createElement("input");
    title.placeholder = "Sheet title";
    title.required = true;
    title.maxLength = 180;
    const description = document.createElement("input");
    description.placeholder = "Description (optional)";
    description.maxLength = 500;
    const url = document.createElement("input");
    url.type = "url";
    url.placeholder = "https://docs.google.com/spreadsheets/...";
    url.required = true;
    url.pattern = "https://docs\\.google\\.com/spreadsheets/.*";
    url.title = "Enter a Google Sheets URL.";
    const addSheet = node("button", "btn btn-primary btn-sm", "Assign Sheet");
    addSheet.type = "submit";
    sheetForm.append(title, description, url, addSheet);
    sheetForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!url.value.startsWith("https://docs.google.com/spreadsheets/")) {
        showMessage("Use a valid Google Sheets URL.", "error");
        return;
      }
      addSheet.disabled = true;
      try {
        await account.api("/rest/v1/customer_sheets", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            customer_id: payment.customer_id,
            title: title.value.trim(),
            description: description.value.trim(),
            url: url.value.trim()
          })
        });
        sheetForm.reset();
        await loadSheets(payment.customer_id, sheetList);
        showMessage("Google Sheet assigned to the customer.", "success");
      } catch (error) {
        showMessage(error.message, "error");
      } finally {
        addSheet.disabled = false;
      }
    });
    sheetsSection.appendChild(sheetForm);
    detailPanel.appendChild(sheetsSection);
    await loadSheets(payment.customer_id, sheetList);

    if (version !== detailVersion) return;
    const actions = node("div", "inline-actions admin-payment-actions");
    if (payment.status === "confirmed") {
      const mail = document.createElement("textarea");
      mail.id = "email-preview";
      mail.className = "email-preview";
      mail.rows = 14;
      mail.value = formatEmail(payment, await account.api(
        `/rest/v1/customer_sheets?${new URLSearchParams({
          select: "title,url",
          customer_id: `eq.${payment.customer_id}`
        })}`
      ));
      if (version !== detailVersion) return;
      actions.append(node("p", "muted-copy", "Copy format for manual email. This does not send an email."));
      actions.append(mail, button("Copy Email Format", "btn btn-primary", copyPreview));
    }
    detailPanel.appendChild(actions);
  }

  async function openConversation(payment) {
    detailVersion++;
    selectedConversation = payment;
    detailPanel.hidden = true;
    chatPanel.hidden = false;
    document.getElementById("admin-chat-title").textContent = `Chat with ${payment.full_name}`;
    await loadConversation();
    chatPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function loadConversation() {
    if (!selectedConversation) return;
    const query = new URLSearchParams({
      select: "id,sender_id,body,created_at",
      customer_id: `eq.${selectedConversation.customer_id}`,
      order: "created_at.desc",
      limit: "100"
    });
    const messages = await account.api(`/rest/v1/customer_messages?${query}`);
    messages.reverse();
    const list = document.getElementById("admin-chat-list");
    list.textContent = "";
    if (!messages.length) list.appendChild(node("p", "muted-copy", "No messages yet."));
    messages.forEach((message) => {
      const row = node("div", `thread-message ${message.sender_id === session.user.id ? "thread-own" : ""}`);
      row.append(
        node("strong", "", message.sender_id === session.user.id ? "You (admin)" : selectedConversation.full_name),
        node("p", "", message.body),
        node("small", "", formatDate(message.created_at))
      );
      list.appendChild(row);
    });
    list.scrollTop = list.scrollHeight;
  }


  const readKey = r => "cx.read."+session.user.id+"."+r.id;
  const isNew = r => r.status==="open" && !localStorage.getItem(readKey(r));
  let checking=false;
  setInterval(async ()=>{
    if(checking || !session || dashboardContent.hidden || document.hidden) return;
    checking=true;
    try {
      const latest=await account.api("/rest/v1/customer_requests?select=id,customer_id,category,subject,description,status,created_at,updated_at&order=created_at.desc&limit=200");
      if (!session || dashboardContent.hidden) return;
      const fresh=latest.filter(r=>!requests.some(old=>old.id===r.id));
      if(fresh.length){
        requests=[...fresh,...requests];
        renderStats();
        await renderRequests(fresh);
      }
    } catch(err){console.warn("Request refresh failed",err)}
    finally {checking=false}
  },5000);
  async function renderRequests(batch=null) {
    if(!batch) requestList.textContent = "";
    const statusFilter = document.getElementById("request-filter-status").value;
    const categoryFilter = document.getElementById("request-filter-category").value;
    const search = document.getElementById("request-search").value.trim().toLowerCase();
    const filteredRequests = (batch||requests).filter((request) => {
      if (statusFilter==="active" ? ["resolved","closed"].includes(request.status) : statusFilter && request.status !== statusFilter) return false;
      if (categoryFilter && request.category !== categoryFilter) return false;
      if (!search) return true;
      const payment = payments.find((row) => row.customer_id === request.customer_id);
      return [request.subject, payment && payment.full_name, payment && payment.email]
        .some((value) => String(value || "").toLowerCase().includes(search));
    });
    if (!filteredRequests.length) {
      if(batch)return;
      requestList.appendChild(node("div", "empty-state", "There are no customer requests."));
      return;
    }
    const messages = await account.api(
      `/rest/v1/request_messages?${new URLSearchParams({
        select: "id,request_id,body,sender_id,is_internal,created_at",
        request_id: `in.(${filteredRequests.map((request) => request.id).join(",")})`,
        order: "created_at.asc"
      })}`
    );
    const messagesByRequest = new Map();
    messages.forEach((message) => {
      if (!messagesByRequest.has(message.request_id)) messagesByRequest.set(message.request_id, []);
      messagesByRequest.get(message.request_id).push(message);
    });
    for (const request of filteredRequests) {
      const payment = payments.find((row) => row.customer_id === request.customer_id);
      const card = node("details","ticket");
      const summary=node("summary");
      const title=node("div","ticket-title");
      title.append(node("strong","",request.subject),node("span","",payment ? payment.full_name : "Customer"),node("small","",[payment?.email,request.category,formatDate(request.created_at)].filter(Boolean).join(" | ")));
      const action=node("b","ticket-action",isNew(request)?"New - Open":"Open");
      card.classList.toggle("unread",isNew(request));
      summary.append(title,node("span","ticket-status",request.status.replace(/_/g," ")),action);
      card.append(summary,node("div","ticket-body",request.description));
      card.addEventListener("toggle",()=>{
        action.textContent=card.open?"Close":"Open";
        if(card.open){
          localStorage.setItem(readKey(request),"1");
          card.classList.remove("unread");
          renderStats();
        }
      });
      const status = document.createElement("select");
      status.setAttribute("aria-label","Request status");
      ["open", "in_progress", "waiting_for_customer", "resolved", "closed"].forEach((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value.replace(/_/g, " ");
        option.selected = request.status === value;
        status.appendChild(option);
      });
      (messagesByRequest.get(request.id) || []).forEach((message) => {
        const reply = node("div", "thread-message");
        reply.append(
          node("strong", "", `${message.sender_id === session.user.id ? "Admin" : (payment && payment.full_name || "Customer")}${message.is_internal ? " · Internal note" : ""}`),
          node("p", "", message.body),
          node("small", "", formatDate(message.created_at))
        );
        card.appendChild(reply);
      });
      const form = node("form", "admin-request-reply");
      const response = document.createElement("textarea");
      response.placeholder = "Reply or internal note";
      response.maxLength = 4000;
      response.required = true;
      const internalLabel = node("label", "consent-row");
      const internal = document.createElement("input");
      internal.type = "checkbox";
      internalLabel.append(internal, document.createTextNode(" Internal note (not visible to customer)"));
      const update = node("button", "btn btn-secondary btn-sm", "Update status");
      update.type = "button";
      update.addEventListener("click", async () => {
        update.disabled = true;
        try {
          await account.api(`/rest/v1/customer_requests?id=eq.${encodeURIComponent(request.id)}`, {
            method: "PATCH",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify({ status: status.value })
          });
          showMessage("Request status updated.", "success");
          await loadData();
        } catch (error) {
          showMessage(error.message, "error");
        } finally {
          update.disabled = false;
        }
      });
      const send = node("button", "btn btn-primary btn-sm", "Send response");
      send.type = "submit";
      form.append(response, internalLabel, send);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        send.disabled = true;
        try {
          await account.api("/rest/v1/request_messages", {
            method: "POST",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify({
              request_id: request.id,
              sender_id: session.user.id,
              body: response.value.trim(),
              is_internal: internal.checked
            })
          });
          if (!internal.checked) {
            await account.api(`/rest/v1/customer_requests?id=eq.${encodeURIComponent(request.id)}`, {
              method: "PATCH",
              headers: { Prefer: "return=minimal" },
              body: JSON.stringify({ status: "waiting_for_customer" })
            });
          }
          showMessage("Request response saved.", "success");
          await loadData();
        } catch (error) {
          showMessage(error.message, "error");
        } finally {
          send.disabled = false;
        }
      });
      const bar=node("div","ticket-tools"); bar.append(status, update); card.append(bar, form);
      if(batch){requestList.querySelector(".empty-state")?.remove();requestList.prepend(card)}else requestList.appendChild(card);
    }
  }

  async function loadData() {
    const paymentQuery = new URLSearchParams({
      select: "customer_id,full_name,email,phone,service_name,amount,currency,transaction_id,paid_at,customer_notes,status,rejection_reason,verified_at,created_at",
      order: "created_at.desc",
      limit: "500"
    });
    const requestQuery = new URLSearchParams({
      select: "id,customer_id,category,subject,description,status,created_at,updated_at",
      order: "created_at.desc",
      limit: "200"
    });
    const legacyQuery=new URLSearchParams(paymentQuery);
    legacyQuery.set("select",legacyQuery.get("select")+",updated_at");
    [legacyPayments, payments, requests] = await Promise.all([
      account.api(`/rest/v1/customer_payments?${legacyQuery}`),
      account.api(`/rest/v1/portal_payments?${paymentQuery}`),
      account.api(`/rest/v1/customer_requests?${requestQuery}`)
    ]);
    payments=payments.map(row=>legacyPayments.find(p=>p.customer_id===row.customer_id && p.transaction_id===row.transaction_id)||row);
    renderStats();
    renderCustomers();
    await renderRequests();
  }

  document.querySelectorAll("[data-admin-tab]").forEach((tabButton) => {
    tabButton.addEventListener("click", () => {

      setTab(tabButton.dataset.adminTab);
    });
  });
  document.getElementById("customer-search").addEventListener("input", renderCustomers);
  document.getElementById("request-search").addEventListener("input", () => {
    renderRequests().catch((error) => showMessage(error.message, "error"));
  });
  ["request-filter-status", "request-filter-category"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => {
      renderRequests().catch((error) => showMessage(error.message, "error"));
    });
  });
  document.getElementById("admin-refresh").addEventListener("click", () => {
    loadData().catch((error) => showMessage(error.message, "error"));
  });
  document.getElementById("admin-chat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selectedConversation) return;
    const body = document.getElementById("admin-chat-message").value.trim();
    if (!body) return;
    const send = event.currentTarget.querySelector("button");
    send.disabled = true;
    try {
      await account.api("/rest/v1/customer_messages", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          customer_id: selectedConversation.customer_id,
          sender_id: session.user.id,
          body
        })
      });
      event.currentTarget.reset();
      await loadConversation();
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      send.disabled = false;
    }
  });
  document.getElementById("admin-chat-close").addEventListener("click", () => {
    chatPanel.hidden = true;
    selectedConversation = null;
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = loginForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    loginStatus.textContent = "";
    try {
      const adminSession = await account.signIn(
        document.getElementById("admin-login-email").value.trim(),
        document.getElementById("admin-login-password").value
      );
      if (!account.isAdmin(adminSession)) {
        showLoginMessage("This account does not have administrator access. Use an account with the admin role.");
        return;
      }
      session = adminSession;
      await showAdminDashboard(adminSession);
    } catch (error) {
      showLoginMessage(error.message);
    } finally {
      submit.disabled = false;
    }
  });

  document.getElementById("admin-signout").addEventListener("click", async () => {
    try {
      await account.signOut();
      window.location.href = "admin.html";
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  async function start() {
    session = await account.currentSession();
    if (!session) {
      showAdminLogin();
      return;
    }
    if (!account.isAdmin(session)) {
      showAdminLogin("This signed-in account does not have administrator access.");
      return;
    }
    await showAdminDashboard(session);
  }

  start().catch((error) => {
    showAdminLogin();
    showLoginMessage(error.message);
  });
})();
