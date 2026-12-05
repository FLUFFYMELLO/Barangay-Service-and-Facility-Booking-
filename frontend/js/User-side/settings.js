// Settings.html - request history (BR12) and cancel (BR13, BR14)

async function initPage() {
    const session = await requireAuth();
    if (!session) return; // Stops the rest of the page from running while redirecting

    const tbody = document.getElementById("history-body");
    const stockSummary = document.getElementById("stock-summary");
    const stockItem = document.getElementById("stock-summary-item");
    const stockText = document.getElementById("stock-summary-text");

    const STATUS = {
        reserved: { label: "Reserved", css: "status-pending" },
        completed: { label: "Completed", css: "status-completed" },
        cancelled_by_resident: { label: "Cancelled by you", css: "status-cancelled" },
        cancelled_by_admin: { label: "Cancelled by admin", css: "status-cancelled" }
    };

    function pad(n) {
        return String(n).padStart(2, "0");
    }

    function todayISO() {
        const d = new Date();
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }

    // "2026-12-10" -> Dec 10, 2026 (no timezone shift)
    function formatDate(iso) {
        const parts = String(iso).split("-");
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    }

    function shortId(kind, id) {
        const text = String(id);
        const clean = text.length > 8 ? text.slice(0, 8).toUpperCase() : text;
        return (kind === "equipment" ? "EQ-" : "FB-") + clean;
    }

    function cell(text) {
        const td = document.createElement("td");
        td.textContent = text;
        return td;
    }

    function messageRow(text) {
        tbody.textContent = "";
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 6;
        td.textContent = text;
        tr.appendChild(td);
        tbody.appendChild(tr);
    }

    function hideStockSummary() {
        stockSummary.style.display = "none";
    }

    // Shows how many are open again after a cancellation
    async function showStockSummary(booking) {
        try {
            if (booking.kind === "equipment") {
                const lookup = await client.from("equipment").select("equipment_id")
                    .eq("equipment_name", booking.resource_name).limit(1);
                const equipmentId = lookup.data && lookup.data[0] ? lookup.data[0].equipment_id : null;
                if (equipmentId === null) return;
                const result = await client.rpc("equipment_remaining",
                    { p_equipment_id: equipmentId, p_date: booking.booking_date });
                if (result.error) return;
                stockItem.textContent = booking.resource_name + " \u00b7 " + formatDate(booking.booking_date);
                stockText.textContent = result.data + " available after cancelling your "
                    + booking.quantity + "-unit request";
            } else {
                stockItem.textContent = booking.resource_name + " \u00b7 " + formatDate(booking.booking_date);
                stockText.textContent = "This date is open again";
            }
            stockSummary.style.display = "";
        } catch (err) {
            console.error("Stock summary error:", err);
        }
    }

    async function cancelBooking(booking, button) {
        if (!window.confirm("Cancel this booking for " + booking.resource_name + " on "
            + formatDate(booking.booking_date) + "?")) {
            return;
        }

        button.disabled = true;
        const { error } = await client.rpc("cancel_my_booking",
            { p_kind: booking.kind, p_id: booking.booking_id });

        if (error) {
            console.error("CANCEL ERROR:", error);
            window.alert(error.message || "This booking could not be cancelled.");
            button.disabled = false;
            return;
        }

        await loadHistory();
        await showStockSummary(booking);
    }

    function renderRows(rows) {
        tbody.textContent = "";
        const today = todayISO();

        rows.forEach(function (booking) {
            const tr = document.createElement("tr");
            const info = STATUS[booking.status] || { label: booking.status, css: "status-pending" };

            tr.appendChild(cell(shortId(booking.kind, booking.booking_id)));
            tr.appendChild(cell(booking.resource_name));
            tr.appendChild(cell(formatDate(booking.booking_date)));
            tr.appendChild(cell(booking.quantity === null ? "1" : String(booking.quantity)));

            const statusCell = document.createElement("td");
            const badge = document.createElement("span");
            badge.className = "status " + info.css;
            badge.textContent = info.label;
            statusCell.appendChild(badge);
            tr.appendChild(statusCell);

            const actionCell = document.createElement("td");
            if (booking.status === "reserved" && booking.booking_date >= today) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "cancel-btn";
                button.textContent = "Cancel";
                button.addEventListener("click", function () { cancelBooking(booking, button); });
                actionCell.appendChild(button);
            } else {
                const note = document.createElement("span");
                note.className = "no-action";
                note.textContent = "No active request";
                actionCell.appendChild(note);
            }
            tr.appendChild(actionCell);

            tbody.appendChild(tr);
        });
    }

    async function loadHistory() {
        const { data, error } = await client.rpc("my_bookings");
        if (error) {
            console.error("HISTORY ERROR:", error);
            messageRow("Could not load your bookings. Please refresh the page.");
            return;
        }
        if (!data || data.length === 0) {
            messageRow("You have no bookings yet.");
            return;
        }
        renderRows(data);
    }

    messageRow("Loading your bookings...");
    await loadHistory();
}

initPage();