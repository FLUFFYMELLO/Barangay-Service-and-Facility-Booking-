// Account-requests.html
// BR17: shows each pending applicant's name, address, valid ID and live selfie.
// The admin approves or rejects the account (BR1).

async function initPage() {
    const session = await requireAuth();
    if (!session) return; // Stops the rest of the page from running while redirecting

    const pendingBody = document.getElementById("requests-body");
    const pendingCount = document.getElementById("pending-count");
    const directoryBody = document.getElementById("directory-body");
    const directoryCount = document.getElementById("directory-count");
    const reviewMessage = document.getElementById("review-message");

    const logoutLink = document.getElementById("logout-btn");
    if (logoutLink) {
        logoutLink.addEventListener("click", async function (event) {
            event.preventDefault();
            await client.auth.signOut();
            window.location.href = "../General/login.html";
        });
    }

    // Review panel (created here so the HTML does not need to change)
    const panel = document.createElement("div");
    panel.style.cssText = "display:none;margin:16px 0;padding:20px;border:1px solid #d0d7de;border-radius:12px;background:#fff;";
    reviewMessage.insertAdjacentElement("afterend", panel);

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function formatDate(value) {
        if (!value) return "-";
        return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    }

    function shortId(prefix, id) {
        return prefix + String(id).slice(0, 6).toUpperCase();
    }

    async function signedUrl(bucket, path) {
        if (!path || path === "temp") return "";
        const { data, error } = await client.storage.from(bucket).createSignedUrl(path, 3600);
        if (error) {
            console.error("Signed URL error:", bucket, path, error);
            return "";
        }
        return data.signedUrl;
    }

    function photo(url, alt, width, height) {
        if (!url) return el("span", "", "No photo");
        const img = document.createElement("img");
        img.src = url;
        img.alt = alt;
        img.style.cssText = "width:" + width + ";height:" + height + ";object-fit:cover;border-radius:6px;border:1px solid #d0d7de;";
        return img;
    }

    function messageRow(body, columns, text) {
        body.textContent = "";
        const tr = document.createElement("tr");
        const td = el("td", "", text);
        td.colSpan = columns;
        tr.appendChild(td);
        body.appendChild(tr);
    }

    function closeReview() {
        panel.style.display = "none";
        panel.textContent = "";
        document.querySelectorAll(".review-btn").forEach(function (button) {
            button.classList.remove("selected");
            button.textContent = "Review";
        });
    }

    async function decide(account, status, buttons) {
        const verb = status === "approved" ? "approve" : "reject";
        if (!window.confirm("Do you want to " + verb + " the account of " + account.full_name + "?")) return;

        buttons.forEach(function (button) { button.disabled = true; });
        const { error } = await client.rpc("admin_set_account_status",
            { p_user_id: account.user_id, p_status: status });

        if (error) {
            console.error("STATUS ERROR:", error);
            window.alert(error.message || "Could not update the account.");
            buttons.forEach(function (button) { button.disabled = false; });
            return;
        }

        closeReview();
        reviewMessage.textContent = account.full_name + " was " + status + ".";
        await loadAll();
    }

    function openReview(account, button) {
        document.querySelectorAll(".review-btn").forEach(function (other) {
            other.classList.remove("selected");
            other.textContent = "Review";
        });
        button.classList.add("selected");
        button.textContent = "Selected";
        reviewMessage.textContent = "Reviewing " + shortId("AC-", account.user_id) + " ("
            + account.full_name + "). Check the valid ID and live selfie before granting access.";

        panel.textContent = "";
        panel.appendChild(el("h3", "", account.full_name));
        panel.appendChild(el("p", "", "Email: " + (account.email || "-")));
        panel.appendChild(el("p", "", "Address: " + account.barangay_address));

        const photos = el("div");
        photos.style.cssText = "display:flex;gap:24px;flex-wrap:wrap;margin:12px 0;";
        [["Valid ID", account.idUrl], ["Live selfie", account.selfieUrl]].forEach(function (item) {
            const box = el("div");
            box.appendChild(el("strong", "", item[0]));
            box.appendChild(el("br"));
            box.appendChild(photo(item[1], item[0], "320px", "240px"));
            photos.appendChild(box);
        });
        panel.appendChild(photos);

        const approve = el("button", "", "Approve");
        approve.type = "button";
        approve.style.cssText = "padding:10px 20px;margin-right:8px;border:0;border-radius:8px;background:#22c55e;color:#fff;font-weight:700;cursor:pointer;";
        const reject = el("button", "", "Reject");
        reject.type = "button";
        reject.style.cssText = "padding:10px 20px;margin-right:8px;border:0;border-radius:8px;background:#a51d2d;color:#fff;font-weight:700;cursor:pointer;";
        const close = el("button", "", "Close");
        close.type = "button";
        close.style.cssText = "padding:10px 20px;border:1px solid #d0d7de;border-radius:8px;background:#fff;cursor:pointer;";

        const all = [approve, reject, close];
        approve.addEventListener("click", function () { decide(account, "approved", all); });
        reject.addEventListener("click", function () { decide(account, "rejected", all); });
        close.addEventListener("click", function () { closeReview(); reviewMessage.textContent = ""; });

        panel.appendChild(approve);
        panel.appendChild(reject);
        panel.appendChild(close);
        panel.style.display = "block";
        panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    async function loadPending() {
        messageRow(pendingBody, 8, "Loading...");
        const { data, error } = await client.rpc("admin_pending_accounts", { p_status: "pending" });
        if (error) {
            console.error("PENDING ERROR:", error);
            pendingCount.textContent = "Could not load";
            messageRow(pendingBody, 8, error.message === "Admins only"
                ? "This page is for admin accounts only."
                : "Could not load the requests. Please refresh.");
            return;
        }

        const accounts = await Promise.all((data || []).map(async function (account) {
            return Object.assign({}, account, {
                idUrl: await signedUrl("resident-ids", account.id_photo_path),
                selfieUrl: await signedUrl("resident-live-photos", account.live_photo_path)
            });
        }));

        pendingCount.textContent = accounts.length + " pending request" + (accounts.length === 1 ? "" : "s");
        if (accounts.length === 0) {
            messageRow(pendingBody, 8, "No pending requests.");
            return;
        }

        pendingBody.textContent = "";
        accounts.forEach(function (account) {
            const tr = document.createElement("tr");
            tr.appendChild(el("td", "", shortId("AC-", account.user_id)));

            const who = document.createElement("td");
            who.appendChild(el("div", "applicant-name", account.full_name));
            who.appendChild(el("div", "applicant-email", account.email || ""));
            tr.appendChild(who);

            tr.appendChild(el("td", "", account.barangay_address));

            const idCell = document.createElement("td");
            idCell.appendChild(photo(account.idUrl, "Valid ID", "96px", "64px"));
            tr.appendChild(idCell);

            const selfieCell = document.createElement("td");
            selfieCell.appendChild(photo(account.selfieUrl, "Live selfie", "64px", "64px"));
            tr.appendChild(selfieCell);

            tr.appendChild(el("td", "", formatDate(account.registered_at)));

            const statusCell = document.createElement("td");
            statusCell.appendChild(el("span", "status status-pending", "Pending"));
            tr.appendChild(statusCell);

            const reviewCell = document.createElement("td");
            const button = el("button", "review-btn", "Review");
            button.type = "button";
            button.addEventListener("click", function () { openReview(account, button); });
            reviewCell.appendChild(button);
            tr.appendChild(reviewCell);

            pendingBody.appendChild(tr);
        });
    }

    async function loadDirectory() {
        const { data, error } = await client.rpc("admin_pending_accounts", { p_status: "approved" });
        if (error) {
            console.error("DIRECTORY ERROR:", error);
            messageRow(directoryBody, 5, "Could not load the directory.");
            return;
        }
        directoryCount.textContent = (data || []).length + " approved resident" + ((data || []).length === 1 ? "" : "s");
        if (!data || data.length === 0) {
            messageRow(directoryBody, 5, "No approved residents yet.");
            return;
        }

        directoryBody.textContent = "";
        data.forEach(function (account) {
            const tr = document.createElement("tr");
            tr.appendChild(el("td", "", shortId("RS-", account.user_id)));
            tr.appendChild(el("td", "resident-name", account.full_name));
            tr.appendChild(el("td", "", account.barangay_address));
            tr.appendChild(el("td", "", formatDate(account.registered_at)));
            const statusCell = document.createElement("td");
            statusCell.appendChild(el("span", "status status-verified", "Verified"));
            tr.appendChild(statusCell);
            directoryBody.appendChild(tr);
        });
    }

    async function loadAll() {
        await Promise.all([loadPending(), loadDirectory()]);
    }

    await loadAll();

    // Live updates: a new registration appears without refreshing
    let reloadTimer = null;
    client.channel("admin-accounts")
        .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, function () {
            clearTimeout(reloadTimer);
            reloadTimer = setTimeout(loadAll, 800);
        })
        .subscribe();
}

initPage();