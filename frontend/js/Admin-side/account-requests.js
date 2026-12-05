// Account-requests.html
// Clicking Review selects that applicant (only one at a time).

async function initPage() {
    const session = await requireAuth();
    if (!session) return; // Stops the rest of the page from running while redirecting

    const reviewButtons = document.querySelectorAll(".review-btn");
    const reviewMessage = document.getElementById("review-message");

    // Puts every Review button back to normal
    function resetButtons() {
        reviewButtons.forEach(function (button) {
            button.classList.remove("selected");
            button.textContent = "Review";
        });
    }

    reviewButtons.forEach(function (button) {
        button.addEventListener("click", function () {
            resetButtons();

            button.classList.add("selected");
            button.textContent = "Selected";

            reviewMessage.textContent = "Reviewing " + button.dataset.request + " (" + button.dataset.name + "). Check the valid ID and live selfie before granting access.";

            // TODO: show the Approve / Reject options here
        });
    });
}

initPage();