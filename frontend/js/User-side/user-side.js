"use strict";

document.addEventListener("DOMContentLoaded", async function () {
    const session = await requireAuth();
    if (!session) return; // Stops the rest of the page from running while redirecting

    const cards = document.querySelectorAll(".booking-options");
    const availabilityStoragePrefix = "barangayPortalAvailability:";
    const statusOverlay = document.getElementById("status-card-overlay");
    const statusCard = document.getElementById("status-card");
    const statusResource = document.getElementById("status-card-resource");
    const statusInventory = document.getElementById("status-card-inventory");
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
    const activeResource = {
        name: "",
        category: "",
        isEquipment: false,
        inventory: null,
        status: ""
    };
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    let selectedDate = null;
    let quantity = 1;
    let activeCard = null;

    // Read each resource's type and displayed availability from its existing card.
    function getResourceFromCard(card) {
        const title = card.querySelector(".option-title-container h2");
        const availability = card.querySelector(".option-availability-container span");
        const statusButton = card.querySelector(".option-btn-status");
        const section = card.parentElement.previousElementSibling;
        const heading = section ? section.querySelector(".option-titles") : null;
        const category = heading ? heading.textContent.trim() : "";
        const isEquipment = heading && heading.id === "equipments";
        const availabilityText = availability ? availability.textContent.trim() : "Available";

        return {
            name: title ? title.textContent.trim() : "Resource",
            category: category,
            isEquipment: Boolean(isEquipment),
            inventory: isEquipment ? Number.parseInt(availabilityText, 10) || 0 : null,
            status: availabilityText,
            isAvailable: statusButton ? !statusButton.classList.contains("not-available") : true
        };
    }

    // Load admin-saved availability while keeping service buttons display-only.
    function applyAdminAvailability(card) {
        const resource = getResourceFromCard(card);
        const statusButton = card.querySelector(".option-btn-status");
        const availability = card.querySelector(".option-availability-container span");
        const savedAvailability = localStorage.getItem(availabilityStoragePrefix + resource.name);

        if (savedAvailability !== "true" && savedAvailability !== "false") {
            if (resource.category === "SERVICES") {
                statusButton.disabled = true;
            }
            return;
        }

        const isAvailable = savedAvailability === "true"
            && (!resource.isEquipment || resource.inventory > 0);

        statusButton.classList.toggle("available", isAvailable);
        statusButton.classList.toggle("not-available", !isAvailable);
        statusButton.textContent = isAvailable ? "AVAILABLE" : "NOT AVAILABLE";
        statusButton.disabled = resource.category === "SERVICES" || !isAvailable;

        if (!resource.isEquipment && availability) {
            availability.textContent = isAvailable ? "Available" : "Unavailable";
        }

        if (activeCard === card) {
            Object.assign(activeResource, getResourceFromCard(card));
            statusInventory.textContent = activeResource.isEquipment
                ? "Units available: " + activeResource.inventory
                : "Status: " + activeResource.status;

            if (!modal.hidden) {
                renderCalendar();
                updateQuantity();
            }
        }
    }

    function showStatusCard(resource, card) {
        Object.assign(activeResource, resource);
        activeCard = card;
        statusResource.textContent = resource.name;
        statusInventory.textContent = resource.isEquipment
            ? "Units available: " + resource.inventory
            : "Status: " + resource.status;
        statusOverlay.hidden = false;
        closeStatusCardButton.focus();
    }

    function closeStatusCard() {
        statusOverlay.hidden = true;
        if (activeCard) {
            activeCard.focus({ preventScroll: true });
        }
    }

    cards.forEach(function (card) {
        applyAdminAvailability(card);
        card.setAttribute("tabindex", "-1");
        card.addEventListener("click", function () {
            showStatusCard(getResourceFromCard(card), card);
        });

        card.addEventListener("keydown", function (event) {
            if (event.target === card && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                showStatusCard(getResourceFromCard(card), card);
            }
        });
    });

    // Keep equipment requests within the stock shown on the card.
    function updateQuantity() {
        const maximum = activeResource.inventory || 0;
        const minimum = maximum > 0 ? 1 : 0;
        quantity = Math.min(Math.max(quantity, minimum), maximum);
        quantityValue.textContent = String(quantity);
        decreaseQuantityButton.disabled = quantity <= minimum;
        increaseQuantityButton.disabled = quantity >= maximum;
        reviewButton.disabled = selectedDate === null || (activeResource.isEquipment && maximum < 1);
    }

    function updateSelectedDate(date) {
        selectedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        selectedDateLabel.textContent = selectedDate.toLocaleDateString(undefined, {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric"
        });
        updateQuantity();
        renderCalendar();
    }

    // Use sample dates for December 2026 and a predictable fallback for other months.
    function getSampleAvailability(date) {
        if (!activeResource.isAvailable || (activeResource.isEquipment && activeResource.inventory < 1)) {
            return "unavailable";
        }

        if (date.getFullYear() === 2026 && date.getMonth() === 11) {
            if (date.getDate() === 3) {
                return activeResource.name === "Tables" ? "tables-only" : "unavailable";
            }

            const unavailableDays = [5, 8, 11, 12, 16, 18, 21, 24, 29];
            return unavailableDays.indexOf(date.getDate()) === -1 ? "available" : "unavailable";
        }

        return date.getDay() === 0 || (date.getDate() + date.getMonth()) % 5 === 0
            ? "unavailable"
            : "available";
    }

    function renderCalendar() {
        while (calendar.firstChild) {
            calendar.removeChild(calendar.firstChild);
        }

        monthLabel.textContent = calendarMonth.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric"
        });

        weekdays.forEach(function (weekday) {
            const label = document.createElement("span");
            label.className = "booking-weekday";
            label.textContent = weekday;
            calendar.appendChild(label);
        });

        const year = calendarMonth.getFullYear();
        const month = calendarMonth.getMonth();
        const firstWeekday = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        for (let blank = 0; blank < firstWeekday; blank += 1) {
            const emptyCell = document.createElement("span");
            emptyCell.className = "booking-calendar-empty";
            calendar.appendChild(emptyCell);
        }

        // Display each date using this resource's sample availability.
        for (let day = 1; day <= daysInMonth; day += 1) {
            const date = new Date(year, month, day);
            const dateButton = document.createElement("button");
            const availability = getSampleAvailability(date);
            const isSelectable = date >= today && availability !== "unavailable";
            const isSelected = selectedDate
                && date.getFullYear() === selectedDate.getFullYear()
                && date.getMonth() === selectedDate.getMonth()
                && date.getDate() === selectedDate.getDate();

            dateButton.type = "button";
            dateButton.className = "booking-date";
            dateButton.textContent = String(day);
            dateButton.setAttribute("aria-label", date.toLocaleDateString(undefined, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric"
            }));

            if (availability === "available") {
                dateButton.classList.add("available-date");
            } else if (availability === "tables-only") {
                dateButton.classList.add("tables-only-date");
            } else {
                dateButton.classList.add("unavailable-date");
            }

            if (isSelectable) {
                dateButton.addEventListener("click", function () {
                    updateSelectedDate(date);
                });
            } else {
                dateButton.disabled = true;
            }

            if (isSelected) {
                dateButton.classList.add("selected-date");
                dateButton.setAttribute("aria-pressed", "true");
            }

            calendar.appendChild(dateButton);
        }
    }

    // Reset the date and quantity whenever a resource's modal is opened.
    function openBookingModal() {
        modalTitle.textContent = "Choose a date";
        modal.classList.remove("review-state");
        modalResource.textContent = activeResource.name;
        chooseDateView.hidden = false;
        reviewView.hidden = true;
        selectedDate = null;
        selectedDateLabel.textContent = "Choose an available date";
        calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        quantity = activeResource.isEquipment && activeResource.inventory > 0 ? 1 : 0;
        quantityContainer.hidden = !activeResource.isEquipment;
        quantityLimit.textContent = activeResource.isEquipment
            ? "Maximum available: " + activeResource.inventory
            : "";
        renderCalendar();
        updateQuantity();
        modal.hidden = false;
        closeModalButton.focus();
    }

    function closeBookingModal() {
        modal.hidden = true;
        checkAvailabilityButton.focus();
    }

    checkAvailabilityButton.addEventListener("click", openBookingModal);

    document.getElementById("previous-month").addEventListener("click", function () {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
        renderCalendar();
    });

    document.getElementById("next-month").addEventListener("click", function () {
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
        if (reviewButton.disabled || selectedDate === null) {
            return;
        }

        modalTitle.textContent = "Review your booking";
        modal.classList.add("review-state");
        modalResource.textContent = "Check the resource, date, and quantity.";
        document.getElementById("review-resource").textContent = activeResource.name;
        document.getElementById("review-date").textContent = selectedDate.toLocaleDateString(undefined, {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric"
        });
        document.getElementById("review-quantity").textContent = activeResource.isEquipment
            ? String(quantity)
            : "Not applicable";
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

    document.getElementById("finish-booking").addEventListener("click", closeBookingModal);
    closeModalButton.addEventListener("click", closeBookingModal);
    document.getElementById("cancel-booking").addEventListener("click", closeBookingModal);
    closeStatusCardButton.addEventListener("click", closeStatusCard);

    modal.addEventListener("click", function (event) {
        if (event.target === modal) {
            closeBookingModal();
        }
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

    window.addEventListener("storage", function (event) {
        if (event.key && event.key.indexOf(availabilityStoragePrefix) === 0) {
            const resourceName = event.key.slice(availabilityStoragePrefix.length);
            cards.forEach(function (card) {
                const title = card.querySelector(".option-title-container h2");
                if (title && title.textContent.trim() === resourceName) {
                    applyAdminAvailability(card);
                }
            });
        }
    });
});