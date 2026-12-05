// bookings.js - used by Facility-bookings.html and Equipment-bookings.html
// The page's <body data-kind="facility"> or <body data-kind="equipment"> decides which bookings to show.
// Bookings are confirmed automatically; the admin can cancel a reserved booking.

async function initPage() {
    const session = await requireAuth();
    if (!session) return; // Stops the rest of the page from running while redirecting

    const kind = document.body.dataset.kind;
    const tbody = document.getElementById("bookings-body");
    const countLabel = document.getElementById("bookings-count");
    const tableNote = document.querySelector(".table-note");

    const STATUS = {
        reserved: { label: "Reserved", css: "status-pending" },
        completed: { label: "Completed", css: "status-completed" },
        cancelled_by_resident: { label: "Cancelled by resident", css: "status-cancelled" },
        cancelled_by_admin: { label: "Cancelled by admin", css: "status-cancelled" }
    };

    const logoutLink = document.getElementById("logout-btn");
    if (logoutLink) {
        logoutLink.addEventListener("click", async function (event) {
            event.preventDefault();
            await client.auth.signOut();
            window.location.href = "../General/login.html";
        });
    }

    function pad(n) { return String(n).padStart(2, "0"); }
    function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
    function addDays(d, days) { const copy = new Date(d); copy.setDate(copy.getDate() + days); return copy; }

    function formatDate(isoDate) {
        const p = String(isoDate).split("-");
        return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]))
            .toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    }

    function shortId(id) {
        return (kind === "equipment" ? "EQ-" : "FB-") + String(id).slice(0, 8).toUpperCase();
    }

    function cell(text, className) {
        const td = document.createElement("td");
        if (className) td.className = className;
        td.textContent = text;
        return td;
    }

    function messageRow(text) {
        tbody.textContent = "";
        const tr = document.createElement("tr");
        const td = cell(text);
        td.colSpan = 7;
        tr.appendChild(td);
        tbody.appendChild(tr);
    }

    async function cancelBooking(row, button) {
        if (!window.confirm("Cancel the booking of " + (row.resident_name || "this resident")
            + " for " + row.resource_name + " on " + formatDate(row.booking_date) + "?")) {
            return;
        }
        button.disabled = true;
        const { error } = await client.rpc("admin_cancel_booking", { p_kind: row.kind, p_id: row.booking_id });
        if (error) {
            console.error("CANCEL ERROR:", error);
            window.alert(error.message || "Could not cancel this booking.");
            button.disabled = false;
            return;
        }
        await load();
    }

    async function load() {
        messageRow("Loading...");
        const today = new Date();
        const { data, error } = await client.rpc("admin_bookings",
            { p_from: iso(addDays(today, -30)), p_to: iso(addDays(today, 120)) });

        if (error) {
            console.error("BOOKINGS ERROR:", error);
            countLabel.textContent = "Could not load";
            messageRow(error.message === "Admins only"
                ? "This page is for admin accounts only."
                : "Could not load the bookings. Please refresh.");
            return;
        }

        const rows = (data || []).filter(function (row) { return row.kind === kind; });
        const reserved = rows.filter(function (row) { return row.status === "reserved"; }).length;
        countLabel.textContent = reserved + " active reservation" + (reserved === 1 ? "" : "s");
        tableNote.textContent = "Showing the last 30 days and the next 120 days";

        if (rows.length === 0) {
            messageRow("No bookings in this period.");
            return;
        }

        tbody.textContent = "";
        rows.forEach(function (row) {
            const tr = document.createElement("tr");
            const info = STATUS[row.status] || { label: row.status, css: "status-pending" };

            tr.appendChild(cell(shortId(row.booking_id)));
            tr.appendChild(cell(row.resident_name || "Unknown resident", "resident-name"));
            tr.appendChild(cell(row.resource_name));
            tr.appendChild(cell(row.quantity === null ? "1" : String(row.quantity)));
            tr.appendChild(cell(formatDate(row.booking_date)));

            const statusCell = document.createElement("td");
            const badge = document.createElement("span");
            badge.className = "status " + info.css;
            badge.textContent = info.label;
            statusCell.appendChild(badge);
            tr.appendChild(statusCell);

            const actionCell = document.createElement("td");
            if (row.status === "reserved") {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "cancel-btn";
                button.textContent = "Cancel";
                button.addEventListener("click", function () { cancelBooking(row, button); });
                actionCell.appendChild(button);
            } else {
                actionCell.textContent = "-";
            }
            tr.appendChild(actionCell);

            tbody.appendChild(tr);
        });
    }

    await load();

    // Live updates: reload when any booking changes (waits a moment so bursts count as one reload)
    let reloadTimer = null;
    function scheduleReload() {
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(load, 600);
    }
    client.channel("admin-bookings-" + kind)
        .on("postgres_changes", { event: "*", schema: "public", table: "equipment_bookings" }, scheduleReload)
        .on("postgres_changes", { event: "*", schema: "public", table: "facility_bookings" }, scheduleReload)
        .subscribe();
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) load();
    });
}

initPage();