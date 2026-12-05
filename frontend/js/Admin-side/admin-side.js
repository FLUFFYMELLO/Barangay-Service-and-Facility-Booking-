// admin-side.js - Dashboard.html
// BR15, BR16: month calendar, bookings of the selected date grouped by resident.
// Past days are grey, days beyond the 60-day booking window are grey, and a day is
// "Some full" when a facility is reserved or an equipment's units are used up that day.
"use strict";

document.addEventListener("DOMContentLoaded", async function () {
    const session = await requireAuth();
    if (!session) return; // Redirects to ../General/login.html if not logged in

    const ACTIVE = ["reserved", "completed"];
    const MAX_DAYS_AHEAD = 60; // same limit as the Resident Portal and the database

    const calendarHeader = document.querySelector(".calendar-header");
    const monthTitle = calendarHeader.querySelector("h3");
    const calendarGrid = document.querySelector(".calendar-grid");
    const detailsCard = document.querySelector(".details-card");
    const pendingValue = document.querySelector(".stat-value");
    const pendingNote = document.querySelector(".stat-note");

    const logoutLink = document.querySelector(".logout-btn");
    if (logoutLink) {
        logoutLink.addEventListener("click", async function (event) {
            event.preventDefault();
            await client.auth.signOut();
            window.location.href = "../General/login.html";
        });
    }

    // Styles for past / not-yet-open days (added here so no CSS file needs to change)
    const extraStyle = document.createElement("style");
    extraStyle.textContent =
        ".calendar-grid .day.past, .calendar-grid .day.closed { background: #eceff3 !important; color: #8a94a3 !important; border-color: #d9dee5 !important; }" +
        ".calendar-grid .day.past small, .calendar-grid .day.closed small { color: #8a94a3 !important; }" +
        ".calendar-grid .day.today { box-shadow: inset 0 0 0 2px #1a85d6; }";
    document.head.appendChild(extraStyle);

    const now = new Date();
    let viewMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    let selectedISO = null;
    let monthRows = [];
    let equipmentTotals = {};

    function pad(n) { return String(n).padStart(2, "0"); }
    function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

    function parseISO(text) {
        const p = String(text).split("-");
        return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function itemRow(name, quantityText, button) {
        const row = document.createElement("li");
        row.appendChild(el("span", "", name));
        const right = el("span", "", quantityText);
        if (button) {
            right.appendChild(document.createTextNode(" "));
            right.appendChild(button);
        }
        row.appendChild(right);
        return row;
    }

    // Month navigation buttons (created here so the HTML does not need to change)
    function navButton(text, label, step) {
        const button = el("button", "", text);
        button.type = "button";
        button.setAttribute("aria-label", label);
        button.style.cssText = "border:0;background:#eaf3fb;border-radius:8px;padding:6px 12px;font-size:18px;cursor:pointer;";
        button.addEventListener("click", function () {
            viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + step, 1);
            selectedISO = null;
            loadMonth();
        });
        return button;
    }
    monthTitle.insertAdjacentElement("beforebegin", navButton("\u2039", "Previous month", -1));
    monthTitle.insertAdjacentElement("afterend", navButton("\u203a", "Next month", 1));

    async function loadPendingCount() {
        const { data, error } = await client.rpc("admin_pending_accounts", { p_status: "pending" });
        if (error) {
            console.error("PENDING COUNT ERROR:", error);
            return;
        }
        pendingValue.textContent = String(data.length);
        pendingNote.textContent = "Resident account requests waiting for approval";
    }

    function rowsOfDay(isoDate) {
        return monthRows.filter(function (row) { return row.booking_date === isoDate; });
    }

    function isDayFull(isoDate) {
        const rows = rowsOfDay(isoDate);
        if (rows.some(function (row) { return row.kind === "facility"; })) return true;
        const used = {};
        rows.forEach(function (row) {
            if (row.kind === "equipment") used[row.resource_name] = (used[row.resource_name] || 0) + Number(row.quantity || 0);
        });
        return Object.keys(used).some(function (name) {
            return equipmentTotals[name] !== undefined && used[name] >= equipmentTotals[name];
        });
    }

    function renderCalendar() {
        monthTitle.textContent = viewMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
        calendarGrid.textContent = "";

        const today = new Date();
        const todayISO = iso(today);
        const lastOpen = new Date(today);
        lastOpen.setDate(lastOpen.getDate() + MAX_DAYS_AHEAD);
        const lastOpenISO = iso(lastOpen);

        const firstWeekday = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1).getDay();
        const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();

        for (let blank = 0; blank < firstWeekday; blank += 1) {
            calendarGrid.appendChild(el("span", "day empty"));
        }

        for (let day = 1; day <= daysInMonth; day += 1) {
            const isoDate = iso(new Date(viewMonth.getFullYear(), viewMonth.getMonth(), day));
            let css;
            let label;

            if (isoDate < todayISO) {
                css = "past";
                const count = rowsOfDay(isoDate).length;
                label = count > 0 ? "Past \u00b7 " + count : "Past";
            } else if (isoDate > lastOpenISO) {
                css = "closed";
                label = "Not open";
            } else if (isDayFull(isoDate)) {
                css = "full";
                label = "Some full";
            } else {
                css = "available";
                label = "Available";
            }

            const button = el("button", "day " + css);
            button.type = "button";
            button.appendChild(el("strong", "", String(day)));
            button.appendChild(el("small", "", label));
            if (isoDate === todayISO) button.classList.add("today");
            if (isoDate === selectedISO) button.classList.add("selected");
            button.addEventListener("click", function () {
                selectedISO = isoDate;
                renderCalendar();
                showDetails(isoDate);
            });
            calendarGrid.appendChild(button);
        }
    }

    async function cancelBooking(row) {
        if (!window.confirm("Cancel " + row.resource_name + " for " + (row.resident_name || "this resident") + "?")) return;
        const { error } = await client.rpc("admin_cancel_booking", { p_kind: row.kind, p_id: row.booking_id });
        if (error) {
            console.error("CANCEL ERROR:", error);
            window.alert(error.message || "Could not cancel this booking.");
            return;
        }
        await loadMonth(selectedISO);
    }

    function showDetails(isoDate) {
        detailsCard.textContent = "";
        const date = parseISO(isoDate);
        detailsCard.appendChild(el("h3", "", date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })));

        const rows = rowsOfDay(isoDate);
        if (rows.length === 0) {
            detailsCard.appendChild(el("p", "details-meta", "No bookings for this date."));
            detailsCard.appendChild(el("p", "details-hint", "Select any date to review its bookings."));
            return;
        }

        const byResident = {};
        rows.forEach(function (row) {
            const name = row.resident_name || "Unknown resident";
            (byResident[name] = byResident[name] || []).push(row);
        });
        const names = Object.keys(byResident);

        detailsCard.appendChild(el("p", "details-meta", names.length + " resident(s) \u00b7 " + rows.length + " booking(s)"));
        detailsCard.appendChild(el("p", "details-group", "Grouped by resident"));

        names.forEach(function (name) {
            const box = el("div", "details-box");
            const list = el("ul", "item-list");
            box.appendChild(el("h4", "", name));
            byResident[name].forEach(function (row) {
                let cancel = null;
                if (row.status === "reserved") {
                    cancel = el("button", "", "Cancel");
                    cancel.type = "button";
                    cancel.style.cssText = "margin-left:8px;border:1px solid #a51d2d;color:#a51d2d;background:#fff;border-radius:6px;padding:2px 8px;cursor:pointer;";
                    cancel.addEventListener("click", function () { cancelBooking(row); });
                }
                list.appendChild(itemRow(row.resource_name, "\u00d7 " + (row.quantity === null ? 1 : row.quantity), cancel));
            });
            box.appendChild(list);
            detailsCard.appendChild(box);
        });

        let facilities = 0;
        let units = 0;
        rows.forEach(function (row) {
            if (row.kind === "facility") facilities += 1;
            else units += Number(row.quantity || 0);
        });
        const totals = el("div", "details-box");
        const totalList = el("ul", "item-list");
        totals.appendChild(el("h4", "", "Daily totals"));
        totalList.appendChild(itemRow("Facilities", "\u00d7 " + facilities));
        totalList.appendChild(itemRow("Equipment units", "\u00d7 " + units));
        totals.appendChild(totalList);
        detailsCard.appendChild(totals);
        detailsCard.appendChild(el("p", "details-hint", "Select any date to review its bookings."));
    }

    async function loadMonth(keepSelected) {
        const from = iso(viewMonth);
        const to = iso(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0));
        const [bookings, equipment] = await Promise.all([
            client.rpc("admin_bookings", { p_from: from, p_to: to }),
            client.from("equipment").select("equipment_name, total_quantity")
        ]);

        if (bookings.error) {
            console.error("BOOKINGS ERROR:", bookings.error);
            detailsCard.textContent = "";
            detailsCard.appendChild(el("p", "details-meta", bookings.error.message === "Admins only"
                ? "This page is for admin accounts only."
                : "Could not load bookings. Please refresh."));
            return;
        }

        equipmentTotals = {};
        (equipment.data || []).forEach(function (item) {
            equipmentTotals[item.equipment_name] = Number(item.total_quantity) || 0;
        });
        monthRows = (bookings.data || []).filter(function (row) { return ACTIVE.indexOf(row.status) !== -1; });

        if (keepSelected) selectedISO = keepSelected;
        renderCalendar();
        if (selectedISO) {
            showDetails(selectedISO);
        } else {
            detailsCard.textContent = "";
            detailsCard.appendChild(el("h3", "", viewMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })));
            detailsCard.appendChild(el("p", "details-hint", "Select any date to review its bookings."));
        }
    }

    selectedISO = iso(now);
    await Promise.all([loadMonth(), loadPendingCount()]);

    // Live updates: bookings and new registrations refresh the dashboard
    let reloadTimer = null;
    function scheduleReload() {
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(function () {
            loadMonth(selectedISO);
            loadPendingCount();
        }, 600);
    }
    client.channel("admin-dashboard")
        .on("postgres_changes", { event: "*", schema: "public", table: "equipment_bookings" }, scheduleReload)
        .on("postgres_changes", { event: "*", schema: "public", table: "facility_bookings" }, scheduleReload)
        .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, scheduleReload)
        .subscribe();
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) scheduleReload();
    });
});