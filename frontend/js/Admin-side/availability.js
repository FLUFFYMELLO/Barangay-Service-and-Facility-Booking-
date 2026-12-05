// Availability.html
// Yes / No buttons turn facilities, equipment and services on or off for residents.
// Saved to the database (is_available), so the Resident Portal changes for everyone.
// Equipment with 0 units can never be set to Yes.

async function initPage() {
    const session = await requireAuth();
    if (!session) return; // Stops the rest of the page from running while redirecting

    const options = document.querySelectorAll(".booking-options");
    const saveBtn = document.getElementById("save-btn");
    const saveMessage = document.getElementById("save-message");

    const TABLES = {
        facility: ["facilities", "facility_id", "facility_name"],
        equipment: ["equipment", "equipment_id", "equipment_name"],
        service: ["services", "service_id", "service_name"]
    };

    const logoutLink = document.getElementById("logout-btn");
    if (logoutLink) {
        logoutLink.addEventListener("click", async function (event) {
            event.preventDefault();
            await client.auth.signOut();
            window.location.href = "../General/login.html";
        });
    }

    function normalize(text) {
        return String(text || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    }

    function getType(option) {
        const header = option.parentElement.previousElementSibling;
        const heading = header ? header.querySelector(".option-titles") : null;
        if (!heading) return "";
        if (heading.id === "facilities") return "facility";
        if (heading.id === "equipments") return "equipment";
        if (heading.id === "services") return "service";
        return "";
    }

    // "Tables (20 units)" -> "Tables"
    function getBaseName(option) {
        return option.querySelector("h2").textContent.trim().replace(/\s*\(\d+\s*units?\)\s*$/i, "");
    }

    function isOutOfStock(option) {
        return option.dataset.type === "equipment" && Number(option.dataset.total) <= 0;
    }

    function toBool(value) {
        if (typeof value === "boolean") return value;
        if (value === null || value === undefined) return true;
        return ["false", "f", "0", "no", "off"].indexOf(String(value).trim().toLowerCase()) === -1;
    }

    function setAvailability(option, isAvailable) {
        const label = option.querySelector(".option-availability");
        option.querySelector(".yes-btn").classList.toggle("selected", isAvailable);
        option.querySelector(".no-btn").classList.toggle("selected", !isAvailable);
        label.textContent = isAvailable ? "Available" : "Unavailable";
        label.classList.toggle("unavailable", !isAvailable);
    }

    async function loadFromDatabase() {
        const [facilities, equipment, services] = await Promise.all([
            client.from("facilities").select("facility_id, facility_name, is_available"),
            client.from("equipment").select("equipment_id, equipment_name, total_quantity, is_available"),
            client.from("services").select("service_id, service_name, is_available")
        ]);

        const records = [];
        (facilities.data || []).forEach(function (r) {
            records.push({ type: "facility", id: r.facility_id, name: r.facility_name, total: null, available: toBool(r.is_available) });
        });
        (equipment.data || []).forEach(function (r) {
            records.push({ type: "equipment", id: r.equipment_id, name: r.equipment_name, total: Number(r.total_quantity) || 0, available: toBool(r.is_available) });
        });
        (services.data || []).forEach(function (r) {
            records.push({ type: "service", id: r.service_id, name: r.service_name, total: null, available: toBool(r.is_available) });
        });

        options.forEach(function (option) {
            const type = getType(option);
            const key = normalize(getBaseName(option));
            const record = records.find(function (r) { return r.type === type && normalize(r.name) === key; });

            option.dataset.type = type;
            if (!record) {
                console.warn("No database record for:", getBaseName(option));
                option.dataset.id = "";
                option.querySelector(".option-availability").textContent = "Not in database";
                return;
            }

            option.dataset.id = String(record.id);
            option.dataset.total = record.total === null ? "" : String(record.total);
            option.dataset.dbAvailable = String(record.available);

            if (type === "equipment") {
                const title = option.querySelector("h2 b") || option.querySelector("h2");
                title.textContent = record.name + " (" + record.total + " units)";
            }
            setAvailability(option, record.available && !isOutOfStock(option));
        });
    }

    // Click events for every Yes / No button
    options.forEach(function (option) {
        option.querySelector(".yes-btn").addEventListener("click", function () {
            if (!option.dataset.id) return;
            setAvailability(option, !isOutOfStock(option)); // zero stock stays unavailable
            saveMessage.textContent = "";
        });
        option.querySelector(".no-btn").addEventListener("click", function () {
            if (!option.dataset.id) return;
            setAvailability(option, false);
            saveMessage.textContent = "";
        });
    });

    saveBtn.addEventListener("click", async function () {
        saveBtn.disabled = true;
        saveMessage.textContent = "Saving...";

        const jobs = [];
        options.forEach(function (option) {
            if (!option.dataset.id) return;
            const wanted = option.querySelector(".yes-btn").classList.contains("selected");
            if (String(wanted) === option.dataset.dbAvailable) return; // unchanged
            const table = TABLES[option.dataset.type];
            jobs.push(
                client.from(table[0]).update({ is_available: wanted })
                    .eq(table[1], option.dataset.id).select()
                    .then(function (result) { return { name: getBaseName(option), result: result }; })
            );
        });

        const results = await Promise.all(jobs);
        const failed = results.filter(function (item) {
            return item.result.error || !item.result.data || item.result.data.length === 0;
        });

        results.forEach(function (item) {
            if (item.result.error) console.error("SAVE ERROR:", item.name, item.result.error);
        });

        if (jobs.length === 0) {
            saveMessage.textContent = "No changes to save.";
        } else if (failed.length === 0) {
            saveMessage.textContent = "Availability saved. The Resident Portal will show these changes.";
        } else {
            saveMessage.textContent = "Could not save: " + failed.map(function (item) { return item.name; }).join(", ")
                + ". Check that you are logged in as an admin.";
        }

        await loadFromDatabase();
        saveBtn.disabled = false;
    });

    await loadFromDatabase();
}

initPage();