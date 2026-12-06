"use strict";

console.log("[portal] user-side.js loaded (v3: auto-confirm + images)");

document.addEventListener("DOMContentLoaded", async function () {
    const session = await requireAuth();
    console.log("[portal] requireAuth result:", session);
    if (!session) {
        console.warn("[portal] stopped: requireAuth returned nothing");
        return;
    }

    const MAX_DAYS_AHEAD = 60; // keep in sync with the database trigger
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const cards = document.querySelectorAll(".booking-options");
    const statusOverlay = document.getElementById("status-card-overlay");
    const statusCard = document.getElementById("status-card");
    const statusResource = document.getElementById("status-card-resource");
    const statusInventory = document.getElementById("status-card-inventory");
    const statusNote = statusCard.querySelector(".status-card-note");
    const closeStatusCardButton = document.getElementById("close-status-card");
    const checkAvailabilityButton = document.getElementById("check-availability-button");
    const modal = document.getElementById("booking-modal");
    const modalTitle = document.getElementById("booking-modal-title");
    const modalResource = document.getElementById("booking-modal-resource");
    const closeModalButton = document.getElementById("close-booking-modal");
    const chooseDateView = document.getElementById("choose-date-view");
    const reviewView = document.getElementById("review-booking-view");
    const calendar = document.getElementById("booking-calendar");
    const monthLabel = document.getElementById("calendar-month-label");
    const selectedDateLabel = document.getElementById("selected-date-label");
    const quantityContainer = document.getElementById("booking-quantity");
    const quantityValue = document.getElementById("booking-quantity-value");
    const quantityLimit = document.getElementById("booking-quantity-limit");
    const decreaseQuantityButton = document.getElementById("decrease-quantity");
    const increaseQuantityButton = document.getElementById("increase-quantity");
    const reviewButton = document.getElementById("review-booking");
    const previousMonthButton = document.getElementById("previous-month");
    const nextMonthButton = document.getElementById("next-month");
    const finishButton = document.getElementById("finish-booking");
    let reviewNote = document.querySelector(".booking-review-note");

    // Creates the note if the HTML does not have it, so the script never crashes
    if (!reviewNote) {
        console.warn("[portal] .booking-review-note not found in the HTML, creating it");
        reviewNote = document.createElement("p");
        reviewNote.className = "booking-review-note";
        reviewView.appendChild(reviewNote);
    }

    // Message lines created here so the HTML does not need to change
    const calendarMessage = document.createElement("p");
    calendarMessage.setAttribute("aria-live", "polite");
    calendar.insertAdjacentElement("afterend", calendarMessage);

    const bookingError = document.createElement("p");
    bookingError.setAttribute("role", "alert");
    bookingError.style.color = "#c0392b";
    reviewNote.insertAdjacentElement("afterend", bookingError);

    let activeResource = null;
    let activeCard = null;
    let calendarMonth = firstOfMonth(startOfToday());
    let selectedDate = null;
    let selectedRemaining = 0;
    let quantity = 1;
    let renderToken = 0;

    // ---------- Date helpers (local time, never toISOString) ----------
    function startOfToday() {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d;
    }

    function firstOfMonth(d) {
        return new Date(d.getFullYear(), d.getMonth(), 1);
    }

    function lastBookableDate() {
        const d = startOfToday();
        d.setDate(d.getDate() + MAX_DAYS_AHEAD);
        return d;
    }

    function pad(n) {
        return String(n).padStart(2, "0");
    }

    function toISODate(d) {
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    }

    function formatLong(d) {
        return d.toLocaleDateString(undefined, {
            weekday: "long", year: "numeric", month: "long", day: "numeric"
        });
    }

    function normalize(text) {
        return String(text || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    }

    // ---------- Debug + safe boolean reading ----------
    const DEBUG = true; // set to false before deployment
    function debugLog() {
        if (DEBUG) console.log.apply(console, ["[portal]"].concat(Array.from(arguments)));
    }

    // Reads true/false even if the column holds text like 'false' or 'f'
    function toBool(value, fallback) {
        if (value === null || value === undefined) return fallback;
        if (typeof value === "boolean") return value;
        const text = String(value).trim().toLowerCase();
        if (["false", "f", "0", "no", "n", "off"].indexOf(text) !== -1) return false;
        if (["true", "t", "1", "yes", "y", "on"].indexOf(text) !== -1) return true;
        return fallback;
    }

    // Accepts a full URL or a path inside the "assets" bucket
    function resolveImageUrl(value) {
        if (!value) return "";
        if (/^(https?:|data:)/i.test(value)) return value;
        return client.storage.from("assets").getPublicUrl(value).data.publicUrl;
    }

    // ---------- Cards <-> database records ----------
    function getCardType(card) {
        const section = card.parentElement.previousElementSibling;
        const heading = section ? section.querySelector(".option-titles") : null;
        if (!heading) return "";
        if (heading.id === "facilities") return "facility";
        if (heading.id === "equipments") return "equipment";
        if (heading.id === "services") return "service";
        return "";
    }

    function getCardTitle(card) {
        const title = card.querySelector(".option-title-container h2");
        return title ? title.textContent.trim() : "Resource";
    }

    function applyRecord(card, type, record) {
        const button = card.querySelector(".option-btn-status");
        const label = card.querySelector(".option-availability-container p");
        const value = card.querySelector(".option-availability-container span");
        const isAvailable = Boolean(record) && record.isAvailable;

        card.dataset.type = type;
        card.dataset.id = record ? String(record.id) : "";
        card.dataset.total = record && record.total !== null ? String(record.total) : "";
        card.dataset.available = String(isAvailable);

        if (type === "equipment" && label && label.childNodes[0]) {
            label.childNodes[0].nodeValue = "Total units: ";
            value.textContent = isAvailable ? String(record.total) : "Unavailable";
        } else if (value) {
            value.textContent = isAvailable ? "Available" : "Unavailable";
        }

        // Picture from the "assets" bucket; keeps the old picture if missing or broken
        const img = card.querySelector(".option-image");
        if (img) {
            if (!img.dataset.fallbackSrc) img.dataset.fallbackSrc = img.src;
            const url = record ? resolveImageUrl(record.imageUrl) : "";
            img.onerror = function () {
                console.warn("[portal] image failed to load:", url);
                img.onerror = null;
                img.src = img.dataset.fallbackSrc;
            };
            img.src = url || img.dataset.fallbackSrc;
            debugLog("image for", getCardTitle(card), "->", url || "(none, keeping default)");
        }

        button.classList.toggle("available", isAvailable);
        button.classList.toggle("not-available", !isAvailable);
        button.textContent = isAvailable ? "AVAILABLE" : "NOT AVAILABLE";
        button.disabled = type === "service" || !isAvailable;
    }

    async function refreshCatalog() {
        const [equipment, facilities, services] = await Promise.all([
            client.from("equipment").select("equipment_id, equipment_name, total_quantity, is_available, image_url"),
            client.from("facilities").select("facility_id, facility_name, is_available, image_url"),
            client.from("services").select("service_id, service_name, is_available, image_url")
        ]);

        [equipment, facilities, services].forEach(function (result) {
            if (result.error) console.error("Catalog load error:", result.error);
        });

        if (DEBUG) {
            console.group("[portal] raw catalog from database");
            console.log("facilities:", facilities.data);
            console.log("equipment:", equipment.data);
            console.log("services:", services.data);
            console.groupEnd();
        }

        const records = [];
        (facilities.data || []).forEach(function (r) {
            records.push({
                type: "facility", id: r.facility_id, name: r.facility_name,
                total: null, isAvailable: toBool(r.is_available, true), imageUrl: r.image_url
            });
        });
        (equipment.data || []).forEach(function (r) {
            records.push({
                type: "equipment", id: r.equipment_id, name: r.equipment_name,
                total: Number(r.total_quantity) || 0,
                isAvailable: toBool(r.is_available, true) && Number(r.total_quantity) > 0,
                imageUrl: r.image_url
            });
        });
        (services.data || []).forEach(function (r) {
            records.push({
                type: "service", id: r.service_id, name: r.service_name,
                total: null, isAvailable: toBool(r.is_available, true), imageUrl: r.image_url
            });
        });

        cards.forEach(function (card) {
            const type = getCardType(card);
            const key = normalize(getCardTitle(card));
            const record = records.find(function (r) {
                return r.type === type && normalize(r.name) === key;
            });
            if (!record) {
                console.warn("[portal] NO MATCH for card:", JSON.stringify(getCardTitle(card)),
                    "(" + type + "). Database names of that type:",
                    records.filter(function (r) { return r.type === type; })
                        .map(function (r) { return r.name; }));
            }
            applyRecord(card, type, record || null);
        });
    }

    function getResourceFromCard(card) {
        const type = card.dataset.type || getCardType(card);
        return {
            type: type,
            id: card.dataset.id || null,
            name: getCardTitle(card),
            isEquipment: type === "equipment",
            isService: type === "service",
            total: Number(card.dataset.total) || 0,
            isAvailable: card.dataset.available === "true"
        };
    }

    // ---------- Status card ----------
    function showStatusCard(card) {
        activeResource = getResourceFromCard(card);
        activeCard = card;
        statusResource.textContent = activeResource.name;

        if (activeResource.isEquipment) {
            statusInventory.textContent = activeResource.isAvailable
                ? "Total units: " + activeResource.total
                : "Currently unavailable";
            statusNote.textContent = "Choose a date to see how many are left.";
        } else if (activeResource.isService) {
            statusInventory.textContent = "Status: " + (activeResource.isAvailable ? "Available" : "Unavailable");
            statusNote.textContent = "This service is not booked online.";
        } else {
            statusInventory.textContent = "Status: " + (activeResource.isAvailable ? "Available" : "Unavailable");
            statusNote.textContent = "Choose a date to see when it is open.";
        }

        checkAvailabilityButton.hidden = activeResource.isService || !activeResource.isAvailable;
        statusOverlay.hidden = false;
        closeStatusCardButton.focus();
    }

    function closeStatusCard() {
        statusOverlay.hidden = true;
        if (activeCard) activeCard.focus({ preventScroll: true });
    }

    cards.forEach(function (card) {
        card.setAttribute("tabindex", "-1");
        card.addEventListener("click", function () { showStatusCard(card); });
        card.addEventListener("keydown", function (event) {
            if (event.target === card && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                showStatusCard(card);
            }
        });
    });

    // ---------- Backend calls ----------
    // Returns { "YYYY-MM-DD": remainingNumber } for equipment,
    // or { "YYYY-MM-DD": true } for reserved facility dates.
    async function fetchMonthAvailability(resource, monthStart) {
        const from = toISODate(monthStart);
        const to = toISODate(new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0));
        const result = {};

        if (resource.isEquipment) {
            const { data, error } = await client.rpc("equipment_remaining_range", {
                p_equipment_id: resource.id, p_from: from, p_to: to
            });
            debugLog("equipment_remaining_range", { id: resource.id, from: from, to: to },
                "rows:", data ? data.length : data, "error:", error);
            if (error) throw error;
            (data || []).forEach(function (row) { result[row.booking_day] = row.remaining; });

            if (DEBUG) {
                const reduced = (data || []).filter(function (row) {
                    return row.remaining !== resource.total;
                });
                console.log("[portal] dates where remaining differs from total (" + resource.total + "):",
                    reduced.length ? reduced : "NONE - no bookings counted this month");
            }
        } else {
            const { data, error } = await client.rpc("facility_reserved_dates", {
                p_facility_id: resource.id, p_from: from, p_to: to
            });
            debugLog("facility_reserved_dates", { id: resource.id, from: from, to: to },
                "reserved:", data, "error:", error);
            if (error) throw error;
            (data || []).forEach(function (row) { result[row.reserved_date] = true; });
        }
        return result;
    }

    function friendlyError(error) {
        if (error && error.code === "42501") {
            return "Your account must be approved before you can book.";
        }
        return (error && error.message) || "Something went wrong. Please try again.";
    }

    async function submitBooking() {
        if (!activeResource || !selectedDate) return;
        finishButton.disabled = true;
        bookingError.textContent = "";

        const { data: userData } = await client.auth.getUser();
        const user = userData ? userData.user : null;
        if (!user) {
            bookingError.textContent = "Your session expired. Please log in again.";
            finishButton.disabled = false;
            return;
        }

        // Business rule: bookings are confirmed immediately; admin can cancel later
        const row = {
            user_id: user.id,
            booking_date: toISODate(selectedDate),
            status: "reserved"
        };
        let table;
        if (activeResource.isEquipment) {
            table = "equipment_bookings";
            row.equipment_id = activeResource.id;
            row.quantity = quantity;
        } else {
            table = "facility_bookings";
            row.facility_id = activeResource.id;
        }

        debugLog("inserting into", table, row);
        const { error } = await client.from(table).insert([row]);
        if (error) {
            console.error("BOOKING ERROR:", error);
            bookingError.textContent = friendlyError(error);
            finishButton.disabled = false;
            return;
        }

        if (DEBUG) {
            const latest = await client.from(table).select("*")
                .eq("user_id", user.id).order("created_at", { ascending: false }).limit(3);
            console.log("[portal] this user's latest rows in", table + ":", latest.error || latest.data);

            const probe = activeResource.isEquipment
                ? await client.rpc("equipment_remaining",
                    { p_equipment_id: activeResource.id, p_date: row.booking_date })
                : await client.rpc("facility_reserved_dates",
                    { p_facility_id: activeResource.id, p_from: row.booking_date, p_to: row.booking_date });
            console.log("[portal] availability for that date AFTER booking:", probe.error || probe.data);
        }

        alert("Booking confirmed! You can view or cancel it in your booking history.");
        closeBookingModal();
        refreshCatalog();
    }

    // ---------- Calendar ----------
    function updateQuantity() {
        if (activeResource && activeResource.isEquipment) {
            const maximum = selectedDate ? selectedRemaining : 0;
            const minimum = maximum > 0 ? 1 : 0;
            quantity = Math.min(Math.max(quantity, minimum), maximum);
            quantityValue.textContent = String(quantity);
            quantityLimit.textContent = selectedDate
                ? "Remaining on this date: " + maximum
                : "Choose a date to see how many are left.";
            decreaseQuantityButton.disabled = quantity <= minimum;
            increaseQuantityButton.disabled = quantity >= maximum;
            reviewButton.disabled = selectedDate === null || maximum < 1;
        } else {
            reviewButton.disabled = selectedDate === null;
        }
    }

    function selectDate(date, remaining, button) {
        selectedDate = date;
        selectedRemaining = remaining;
        quantity = 1;
        selectedDateLabel.textContent = formatLong(date);
        calendar.querySelectorAll(".selected-date").forEach(function (el) {
            el.classList.remove("selected-date");
            el.removeAttribute("aria-pressed");
        });
        button.classList.add("selected-date");
        button.setAttribute("aria-pressed", "true");
        updateQuantity();
    }

    async function renderCalendar() {
        const token = ++renderToken;
        const today = startOfToday();
        const lastBookable = lastBookableDate();

        while (calendar.firstChild) calendar.removeChild(calendar.firstChild);

        monthLabel.textContent = calendarMonth.toLocaleDateString(undefined, {
            month: "long", year: "numeric"
        });
        previousMonthButton.disabled = calendarMonth <= firstOfMonth(today);
        nextMonthButton.disabled =
            new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1) > lastBookable;

        calendarMessage.textContent = "Loading availability...";
        let month = null;
        try {
            month = await fetchMonthAvailability(activeResource, calendarMonth);
        } catch (err) {
            console.error("AVAILABILITY ERROR:", err);
        }
        if (token !== renderToken) return; // a newer render replaced this one
        calendarMessage.textContent = month ? "" : "Could not load availability. Please try again.";

        weekdays.forEach(function (weekday) {
            const label = document.createElement("span");
            label.className = "booking-weekday";
            label.textContent = weekday;
            calendar.appendChild(label);
        });

        const year = calendarMonth.getFullYear();
        const monthIndex = calendarMonth.getMonth();
        const firstWeekday = new Date(year, monthIndex, 1).getDay();
        const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

        for (let blank = 0; blank < firstWeekday; blank += 1) {
            const emptyCell = document.createElement("span");
            emptyCell.className = "booking-calendar-empty";
            calendar.appendChild(emptyCell);
        }

        for (let day = 1; day <= daysInMonth; day += 1) {
            const date = new Date(year, monthIndex, day);
            const iso = toISODate(date);
            const inWindow = date >= today && date <= lastBookable;
            const dateButton = document.createElement("button");

            let remaining = null;
            let isFree = false;
            if (month && inWindow) {
                if (activeResource.isEquipment) {
                    remaining = month[iso] === undefined ? 0 : month[iso];
                    isFree = remaining > 0;
                } else {
                    isFree = !month[iso];
                }
            }

            dateButton.type = "button";
            dateButton.className = "booking-date " + (isFree ? "available-date" : "unavailable-date");
            dateButton.textContent = String(day);
            dateButton.setAttribute("aria-label", formatLong(date));
            if (isFree && activeResource.isEquipment) {
                dateButton.title = remaining + " left";
            }

            if (isFree) {
                dateButton.addEventListener("click", function () {
                    selectDate(date, remaining, dateButton);
                });
            } else {
                dateButton.disabled = true;
            }

            if (selectedDate && toISODate(selectedDate) === iso) {
                dateButton.classList.add("selected-date");
                dateButton.setAttribute("aria-pressed", "true");
            }

            calendar.appendChild(dateButton);
        }
    }

    // ---------- Booking modal ----------
    function openBookingModal() {
        if (!activeResource || activeResource.isService || !activeResource.isAvailable) return;

        modalTitle.textContent = "Choose a date";
        modal.classList.remove("review-state");
        modalResource.textContent = activeResource.name;
        chooseDateView.hidden = false;
        reviewView.hidden = true;
        selectedDate = null;
        selectedRemaining = 0;
        quantity = 1;
        selectedDateLabel.textContent = "Choose an available date";
        calendarMonth = firstOfMonth(startOfToday());
        quantityContainer.hidden = !activeResource.isEquipment;
        bookingError.textContent = "";
        reviewNote.textContent = "Your booking will be confirmed right away. You can cancel it later from your history.";
        finishButton.textContent = "Confirm booking";
        finishButton.disabled = false;
        updateQuantity();
        renderCalendar();
        modal.hidden = false;
        closeModalButton.focus();
    }

    function closeBookingModal() {
        modal.hidden = true;
        checkAvailabilityButton.focus();
    }

    checkAvailabilityButton.addEventListener("click", openBookingModal);

    previousMonthButton.addEventListener("click", function () {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
        renderCalendar();
    });

    nextMonthButton.addEventListener("click", function () {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
        renderCalendar();
    });

    decreaseQuantityButton.addEventListener("click", function () {
        quantity -= 1;
        updateQuantity();
    });

    increaseQuantityButton.addEventListener("click", function () {
        quantity += 1;
        updateQuantity();
    });

    reviewButton.addEventListener("click", function () {
        if (reviewButton.disabled || selectedDate === null) return;

        modalTitle.textContent = "Review your booking";
        modal.classList.add("review-state");
        modalResource.textContent = "Check the resource, date, and quantity.";
        document.getElementById("review-resource").textContent = activeResource.name;
        document.getElementById("review-date").textContent = formatLong(selectedDate);
        document.getElementById("review-quantity").textContent = activeResource.isEquipment
            ? String(quantity)
            : "Not applicable";
        bookingError.textContent = "";
        chooseDateView.hidden = true;
        reviewView.hidden = false;
        document.getElementById("back-to-calendar").focus();
    });

    document.getElementById("back-to-calendar").addEventListener("click", function () {
        modalTitle.textContent = "Choose a date";
        modal.classList.remove("review-state");
        modalResource.textContent = activeResource.name;
        reviewView.hidden = true;
        chooseDateView.hidden = false;
        reviewButton.focus();
    });

    finishButton.addEventListener("click", submitBooking);
    closeModalButton.addEventListener("click", closeBookingModal);
    document.getElementById("cancel-booking").addEventListener("click", closeBookingModal);
    closeStatusCardButton.addEventListener("click", closeStatusCard);

    modal.addEventListener("click", function (event) {
        if (event.target === modal) closeBookingModal();
    });

    document.addEventListener("click", function (event) {
        if (modal.hidden
            && !statusOverlay.hidden
            && !statusCard.contains(event.target)
            && !event.target.closest(".booking-options")) {
            closeStatusCard();
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && !modal.hidden) {
            closeBookingModal();
        } else if (event.key === "Escape" && !statusOverlay.hidden) {
            closeStatusCard();
        }
    });

    // Pick up admin on/off changes when the resident returns to this tab
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden) refreshCatalog();
    });

    try {
        await refreshCatalog();
        console.log("[portal] catalog refreshed");
    } catch (err) {
        console.error("[portal] refreshCatalog failed:", err);
    }
});