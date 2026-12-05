// Availability.html
// Yes / No buttons change the label of each option.
// Items with "(0 units)" in the name can never be set to Yes.

async function initPage() {
    const session = await requireAuth();
    if (!session) return; // Stops the rest of the page from running while redirecting

    const options = document.querySelectorAll(".booking-options");
    const saveBtn = document.getElementById("save-btn");
    const saveMessage = document.getElementById("save-message");
    const availabilityStoragePrefix = "barangayPortalAvailability:";

    // Changes the Yes / No buttons and the label of one option
    function setAvailability(option, isAvailable) {
        const label = option.querySelector(".option-availability");
        const yesBtn = option.querySelector(".yes-btn");
        const noBtn = option.querySelector(".no-btn");

        yesBtn.classList.toggle("selected", isAvailable);
        noBtn.classList.toggle("selected", !isAvailable);

        label.textContent = isAvailable ? "Available" : "Unavailable";
        label.classList.toggle("unavailable", !isAvailable);
    }

    // Gets the name of the option, example: "Chairs (0 units)"
    function getName(option) {
        return option.querySelector("h2").textContent.trim();
    }

    function getAvailabilityStorageKey(option) {
        const name = getName(option).replace(/\s+\(\d+ units\)$/, "");
        return availabilityStoragePrefix + name;
    }

    // Click events for every Yes / No button
    options.forEach(function (option) {
        const yesBtn = option.querySelector(".yes-btn");
        const noBtn = option.querySelector(".no-btn");
        const outOfStock = getName(option).includes("(0 units)");
        const savedAvailability = localStorage.getItem(getAvailabilityStorageKey(option));

        if (savedAvailability === "true" || savedAvailability === "false") {
            setAvailability(option, savedAvailability === "true" && !outOfStock);
        }

        yesBtn.addEventListener("click", function () {
            setAvailability(option, !outOfStock); // zero stock stays unavailable
            saveMessage.textContent = "";
        });

        noBtn.addEventListener("click", function () {
            setAvailability(option, false);
            saveMessage.textContent = "";
        });
    });

    // Save button
    saveBtn.addEventListener("click", function () {
        const availability = [];

        options.forEach(function (option) {
            availability.push({
                name: getName(option),
                available: option.querySelector(".yes-btn").classList.contains("selected")
            });
            localStorage.setItem(
                getAvailabilityStorageKey(option),
                String(option.querySelector(".yes-btn").classList.contains("selected"))
            );
        });

        // TODO: send "availability" to the backend / API here
        console.log("Availability saved:", availability);

        saveMessage.textContent = "Availability saved. The Resident Portal will show these changes.";
    });
}

initPage();