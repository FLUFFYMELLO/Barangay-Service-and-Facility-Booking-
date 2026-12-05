// admin-side.js
"use strict";

document.addEventListener("DOMContentLoaded", async function () {
    const session = await requireAuth();
    if (!session) return; // Redirects to ../General/login.html if not logged in

    // Add your admin page logic below this line
});

// Dashboard.html
// Clicking a day in the calendar selects it and shows that day's requests in the details panel.
// The requests below are sample data (same records as the booking pages).

const MONTH_NAME = "December";
const YEAR = 2026;

const dayButtons = document.querySelectorAll("button.day");
const detailsCard = document.getElementById("details-card");


// Sample requests grouped by day, then by resident
// type: "facility" or "equipment"
const requestsByDay = {
    2: [
        { resident: "Maria Santos", items: [
            { name: "Covered court", type: "facility", quantity: 1 },
            { name: "Monobloc chairs", type: "equipment", quantity: 30 }
        ] }
    ],
    3: [
        { resident: "Juan Dela Cruz", items: [
            { name: "Multi-purpose hall", type: "facility", quantity: 1 },
            { name: "Folding tables", type: "equipment", quantity: 6 }
        ] }
    ],
    4: [
        { resident: "Ana Reyes", items: [
            { name: "Outdoor Event Place", type: "facility", quantity: 1 },
            { name: "Tent", type: "equipment", quantity: 1 }
        ] }
    ],
    5: [
        { resident: "Carlo Mendoza", items: [
            { name: "Covered court", type: "facility", quantity: 1 },
            { name: "Tent", type: "equipment", quantity: 1 }
        ] }
    ],
    6: [
        { resident: "Elena Garcia", items: [
            { name: "Multi-purpose hall", type: "facility", quantity: 1 },
            { name: "Monobloc chairs", type: "equipment", quantity: 20 }
        ] }
    ],
    7: [
        { resident: "Ramon Flores", items: [
            { name: "Outdoor Event Place", type: "facility", quantity: 1 },
            { name: "Folding tables", type: "equipment", quantity: 4 }
        ] }
    ]
};


// Creates an element with a class and text
function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text) {
        element.textContent = text;
    }

    return element;
}


// Creates one list row: item name on the left, quantity on the right
function createItemRow(name, quantity) {
    const row = document.createElement("li");

    row.appendChild(createElement("span", "", name));
    row.appendChild(createElement("span", "", "\u00d7 " + quantity));

    return row;
}


// Counts the requests, facilities and equipment units of one day
function getTotals(residents) {
    let requests = 0;
    let facilities = 0;
    let equipmentUnits = 0;

    residents.forEach(function (resident) {
        resident.items.forEach(function (item) {
            requests++;

            if (item.type === "facility") {
                facilities += item.quantity;
            } else {
                equipmentUnits += item.quantity;
            }
        });
    });

    return { requests: requests, facilities: facilities, equipmentUnits: equipmentUnits };
}


// Builds the box of one resident
function createResidentBox(resident) {
    const box = createElement("div", "details-box");
    const list = createElement("ul", "item-list");

    box.appendChild(createElement("h4", "", resident.resident));

    resident.items.forEach(function (item) {
        list.appendChild(createItemRow(item.name, item.quantity));
    });

    box.appendChild(list);
    box.appendChild(createElement("p", "pending-note", resident.items.length + " pending requests"));

    return box;
}


// Builds the daily totals box
function createTotalsBox(residents, totals) {
    const box = createElement("div", "details-box");
    const list = createElement("ul", "item-list");

    box.appendChild(createElement("h4", "", "Daily totals"));
    list.appendChild(createItemRow("Facilities", totals.facilities));
    list.appendChild(createItemRow("Equipment units", totals.equipmentUnits));
    box.appendChild(list);
    box.appendChild(createElement("p", "details-meta", totals.requests + " requests under " + residents.length + " resident(s)"));

    return box;
}


// Shows the details of the selected day
function showDetails(day) {
    const residents = requestsByDay[day] || [];

    detailsCard.innerHTML = "";
    detailsCard.appendChild(createElement("h3", "", MONTH_NAME + " " + day + ", " + YEAR));

    if (residents.length === 0) {
        detailsCard.appendChild(createElement("p", "details-meta", "No requests for this date."));
        detailsCard.appendChild(createElement("p", "details-hint", "Select any date to review its requests."));
        return;
    }

    const totals = getTotals(residents);

    detailsCard.appendChild(createElement("p", "details-meta", residents.length + " resident(s) \u00b7 " + totals.requests + " requests"));
    detailsCard.appendChild(createElement("p", "details-group", "Grouped by resident"));

    residents.forEach(function (resident) {
        detailsCard.appendChild(createResidentBox(resident));
    });

    detailsCard.appendChild(createTotalsBox(residents, totals));
    detailsCard.appendChild(createElement("p", "details-hint", "Select any date to review its requests."));
}


// Click event for every day in the calendar
dayButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        dayButtons.forEach(function (other) {
            other.classList.remove("selected");
        });

        button.classList.add("selected");
        showDetails(Number(button.querySelector("strong").textContent));
    });
});